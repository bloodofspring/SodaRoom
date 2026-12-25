#!/usr/bin/env bash
# Chains agent team steps from pipeline.json after subagentStop.
# Falls back to legacy phase-based flow when pipeline.json is absent.

set -euo pipefail

input=$(cat)

INPUT="$input" node <<'NODE'
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TEAM_ROOT = path.join(process.cwd(), '.ai.local', 'team');

const inputRaw = process.env.INPUT || '';
let hookInput;
try {
  hookInput = JSON.parse(inputRaw);
} catch {
  process.stdout.write('{}');
  process.exit(0);
}

// Claude Code SubagentStop has hook_event_name / agent_type / stop_hook_active, not status.
// Kebab-case agent_type (preset roles) is the completed signal. Empty or non-kebab
// types (Claude internal agents) do not advance the pipeline. stop_hook_active
// means this hook already continued the turn — do not recurse.
// Manual pipes of {"status":"completed"} skip this block.
if (hookInput.hook_event_name === 'SubagentStop') {
  if (hookInput.stop_hook_active === true) {
    process.stdout.write('{}');
    process.exit(0);
  }
  const agentType = typeof hookInput.agent_type === 'string' ? hookInput.agent_type : '';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(agentType)) {
    process.stdout.write('{}');
    process.exit(0);
  }
  if (hookInput.status == null) hookInput.status = 'completed';
}

if (hookInput.status !== 'completed') {
  process.stdout.write('{}');
  process.exit(0);
}

// The orchestrator passes TEAM_TASK_SLUG on every hook call. The single-slot
// active-task.json pointer is a fallback for the UI and older hosts; parallel
// sessions otherwise overwrite it and silently no-op each other's hooks.
let slug = process.env.TEAM_TASK_SLUG;
if (!slug) {
  const activePath = path.join(TEAM_ROOT, 'active-task.json');

  if (!fs.existsSync(activePath)) {
    process.stdout.write('{}');
    process.exit(0);
  }

  let active;
  try {
    active = JSON.parse(fs.readFileSync(activePath, 'utf8'));
  } catch {
    process.stdout.write('{}');
    process.exit(0);
  }
  slug = active.slug;
}
// Reject non-kebab / traversal slugs: the runtime writes status.json and
// metrics.json under tasks/<slug>, so an unchecked slug could escape the tree.
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
if (typeof slug !== 'string' || slug.length > 48 || !SLUG_RE.test(slug)) {
  process.stdout.write('{}');
  process.exit(0);
}

const taskDir = path.join(TEAM_ROOT, 'tasks', slug);
const statusPath = path.join(taskDir, 'status.json');
const pipelinePath = path.join(taskDir, 'pipeline.json');
const METRICS_PATH = path.join(taskDir, 'metrics.json');
const METRICS_LOCK = `${METRICS_PATH}.lock`;
// Pipeline step graph is assigned once pipeline.json is parsed; declared early so the
// gate-resume branch can schedule from the graph before the main parse point.
let steps = [];

if (!fs.existsSync(statusPath)) {
  process.stdout.write('{}');
  process.exit(0);
}

let status;
const now = new Date().toISOString();
const STACK = 'next';
const PLATFORM = 'claude';

let metricsLockToken = null;
function readMetricsLockToken() {
  try {
    const content = fs.readFileSync(METRICS_LOCK, 'utf8').trim();
    return content.length > 0 ? content : null;
  } catch { return null; }
}
function pidFromToken(token) {
  const match = /^(\d+):/.exec(token || '');
  return match ? Number(match[1]) : null;
}
function isPidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return Boolean(error && error.code === 'EPERM'); }
}
function waitForMetricsLock() {
  // OD-1: advisory lock via create-exclusive (fs.openSync(_, 'wx')) carrying an
  // ownership token, backported from .ai.local/scripts/lock.mjs. Two concurrent
  // subagentStop events serialize; release unlinks only when the file still
  // carries our token. A lock left behind by a killed process is reclaimed only
  // once its mtime is older than STALE_LOCK_MS AND the recorded owner pid is no
  // longer alive, so a slow-but-live owner is never stolen.
  const STALE_LOCK_MS = 30000;
  const token = `${process.pid}:${crypto.randomBytes(8).toString('hex')}`;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    let fd;
    try {
      fd = fs.openSync(METRICS_LOCK, 'wx');
    } catch (error) {
      if (!error || error.code !== 'EEXIST') throw error;
      let stat = null;
      try { stat = fs.statSync(METRICS_LOCK); } catch { /* lock vanished; retry */ }
      const stale = stat !== null && Date.now() - stat.mtimeMs > STALE_LOCK_MS;
      if (stale) {
        const ownerPid = pidFromToken(readMetricsLockToken());
        if (ownerPid === null || !isPidAlive(ownerPid)) {
          try { fs.unlinkSync(METRICS_LOCK); } catch { /* already reclaimed */ }
          continue;
        }
      }
      const until = Date.now() + 10;
      while (Date.now() < until) { /* 10 ms busy-wait */ }
      continue;
    }
    try {
      fs.writeSync(fd, token);
      try { fs.fsyncSync(fd); } catch {}
    } finally {
      try { fs.closeSync(fd); } catch {}
    }
    metricsLockToken = token;
    return;
  }
  throw new Error('metrics lock timeout');
}
function releaseMetricsLock() {
  if (metricsLockToken != null && readMetricsLockToken() === metricsLockToken) {
    try { fs.unlinkSync(METRICS_LOCK); } catch {}
  }
  metricsLockToken = null;
}
let taskLockHeld = false;
function releaseTaskLock() {
  if (!taskLockHeld) return;
  taskLockHeld = false;
  releaseMetricsLock();
}
waitForMetricsLock();
taskLockHeld = true;
process.on('exit', releaseTaskLock);
try {
  status = JSON.parse(fs.readFileSync(statusPath, 'utf8'));
} catch {
  releaseTaskLock();
  process.stdout.write('{}');
  process.exit(0);
}
function mutateMetrics(mutator) {
  const acquiredHere = !taskLockHeld;
  if (acquiredHere) waitForMetricsLock();
  try {
    let metrics;
    try { metrics = JSON.parse(fs.readFileSync(METRICS_PATH, 'utf8')); } catch {
      const runId = status.metricsRunId || `${slug}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      status.metricsRunId = runId;
      // Resolve profile from pipeline.json (preferred) or status.json, falling back to 'unknown'.
      // The router/agent must never write profile into status.json — pipeline.json is the SoT.
      let profile = 'unknown';
      try {
        if (fs.existsSync(pipelinePath)) {
          const pipe = JSON.parse(fs.readFileSync(pipelinePath, 'utf8'));
          if (pipe && (pipe.profile === 'light' || pipe.profile === 'standard' || pipe.profile === 'full')) {
            profile = pipe.profile;
          }
        }
      } catch {}
      if (profile === 'unknown' && (status.profile === 'light' || status.profile === 'standard' || status.profile === 'full')) {
        profile = status.profile;
      }
      metrics = { schemaVersion: 1, task: { runId, slug, preset: 'ai-rules', stack: STACK, platform: PLATFORM, intent: status.intent || 'unknown', profile }, events: [] };
      metrics.events.push({ eventId: `${runId}:task_started`, type: 'task_started', at: now, source: 'hook', attributionConfidence: 'high' });
    }
    mutator(metrics);
    const temporary = `${METRICS_PATH}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(metrics, null, 2) + '\n');
    fs.renameSync(temporary, METRICS_PATH);
  } finally {
    if (acquiredHere) releaseMetricsLock();
  }
}
function appendMetric(event) { mutateMetrics((metrics) => metrics.events.push({ eventId: `${metrics.task.runId}:${Date.now()}:${Math.random().toString(16).slice(2)}`, ...event })); }
function nextAttemptOrdinal(stepIndex, agent) {
  try {
    const metrics = JSON.parse(fs.readFileSync(METRICS_PATH, 'utf8'));
    return metrics.events.reduce((highest, event) => event.type === 'attempt_started' && event.stepIndex === stepIndex && event.agent === agent ? Math.max(highest, Number(event.attempt) || 0) : highest, 0) + 1;
  } catch { return 1; }
}
function roleFor(agent) {
  if (/analyst|architect|router|migration/.test(agent || '')) return 'planning';
  if (/verifier/.test(agent || '')) return 'validation';
  if (/reviewer|auditor/.test(agent || '')) return 'review';
  if (/test|qa/.test(agent || '')) return 'testing';
  if (/writer/.test(agent || '')) return 'docs';
  return 'implementation';
}
const DEFAULT_ARTIFACT_OUTPUT_IDS = {
  'task-router': 'routing',
  'task-analyst': 'analysis',
  'solution-architect': 'architecture',
  'migration-specialist': 'migration-plan',
  debugger: 'debug',
  'ci-investigator': 'ci',
  'feature-developer': 'implementation',
  'build-verifier': 'validation',
  'code-reviewer': 'review',
  'security-reviewer': 'security-review',
  'accessibility-reviewer': 'a11y-review',
  'performance-auditor': 'perf-report',
  'mockup-reviewer': 'mockup-review',
  'api-contract-reviewer': 'api-contract-review',
  'tech-writer': 'documentation',
  'openspec-author': 'openspec-change',
  'qa-tester': 'qa',
  'unit-test-planner': 'unit-test-plan',
  'unit-test-generator': 'unit-test-spec',
  'unit-test-healer': 'unit-test-heal',
  'playwright-test-planner': 'e2e-plan',
  'playwright-test-generator': 'e2e-spec',
  'playwright-test-healer': 'e2e-heal',
};
// Artifact status enum — mirrors the writer (`manifest.mjs`) and the schema
// table in agent-artifact-contracts.md. A receipt outcome is not a status.
const ARTIFACT_STATUSES = ['planned', 'in_progress', 'completed', 'blocked', 'superseded'];
const RECEIPT_OUTCOME_STATUS = { completed: 'completed', blocked: 'blocked', changes_requested: 'blocked', validation_failed: 'blocked' };
function artifactOutputIdFor(step, agent) {
  if (step && typeof step.artifactOutputId === 'string') return step.artifactOutputId;
  if (step?.artifactOutputIds && typeof step.artifactOutputIds[agent] === 'string') return step.artifactOutputIds[agent];
  return DEFAULT_ARTIFACT_OUTPUT_IDS[agent] || agent;
}
function activateAttempts(step, stepIndex, waveId = null, agentsOverride = null) {
  const active = { ...(status.activeAttempts || {}) };
  const agents = Array.isArray(agentsOverride) && agentsOverride.length > 0 ? agentsOverride : getStepAgents(step);
  const parallelGroupId = step.parallel && getStepAgents(step).length > 1 ? `${status.metricsRunId || slug}:step-${stepIndex}` : null;
  for (const agent of agents) {
    const attempt = nextAttemptOrdinal(stepIndex, agent); const runId = status.metricsRunId || `${slug}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    status.metricsRunId = runId; const attemptId = `${runId}:step-${stepIndex}:${agent}:attempt-${attempt}`;
    if (active[attemptId]) continue;
    active[attemptId] = { agent, stepIndex, attempt, startedAt: now, parallelGroupId, waveId: waveId || null };
    appendMetric({ type: 'attempt_started', at: now, attemptId, stepIndex, stepLabel: step.label || null, agent, role: roleFor(agent), attempt, parallelGroupId, waveId: waveId || null, source: 'hook', attributionConfidence: 'high' });
  }
  status.activeAttempts = active;
}
function resolvedAttempt() {
  const active = status.activeAttempts || {}; const entries = Object.entries(active);
  const stableAttemptId = hookInput.attemptId;
  if (stableAttemptId) {
    return active[stableAttemptId]
      ? { attemptId: stableAttemptId, entry: active[stableAttemptId], confidence: 'high' }
      : null;
  }
  if (entries.length === 1) return { attemptId: entries[0][0], entry: entries[0][1], confidence: 'high' };
  try { const receipts = JSON.parse(fs.readFileSync(path.join(taskDir, '.metrics-receipts.json'), 'utf8')); const receipt = Array.isArray(receipts) ? receipts.find((item) => active[item.attemptId]) : null; if (receipt) return { attemptId: receipt.attemptId, entry: active[receipt.attemptId], confidence: 'fallback', source: 'agent' }; } catch {}
  return null;
}
let artifactStallMessage = null;

// A1: seed the manifest a modern pipeline expects instead of advancing without
// one. Exclusive publish via hard link so a producer that wrote the file in the
// meantime is never overwritten; returns null on success (or when the file
// appeared) and the fs error otherwise.
function writeSkeletonManifest(manifestPath) {
  const temporary = `${manifestPath}.${process.pid}.${Date.now()}.seed`;
  const body = JSON.stringify({ schemaVersion: 1, slug, artifacts: [] }, null, 2) + '\n';
  let descriptor = null;
  try {
    descriptor = fs.openSync(temporary, 'wx');
    try { fs.writeSync(descriptor, body); try { fs.fsyncSync(descriptor); } catch {} } finally { fs.closeSync(descriptor); descriptor = null; }
    fs.linkSync(temporary, manifestPath);
    fs.unlinkSync(temporary);
    return null;
  } catch (error) {
    if (descriptor !== null) { try { fs.closeSync(descriptor); } catch {} }
    try { fs.unlinkSync(temporary); } catch {}
    if (error && error.code === 'EEXIST' && fs.existsSync(manifestPath)) return null;
    return String(error && error.message ? error.message : error);
  }
}

function normalizeRepoPath(value) {
  let text = typeof value === 'string' ? value.trim() : '';
  text = text.replace(/\\/g, '/');
  while (text.startsWith('./')) text = text.slice(2);
  if (!text || text === '—' || text === '-' || text === '–') return '';
  if (/[\s()]/.test(text)) return '';
  return text;
}

function isAppPath(file) {
  const normalized = normalizeRepoPath(file);
  return normalized === 'app' || normalized.startsWith('app/') || normalized.startsWith('app/**') || normalized.startsWith('app/*');
}

function isSpecFolderPath(file) {
  const normalized = normalizeRepoPath(file);
  return normalized.startsWith('docs/specs/') || normalized.startsWith('docs/specs/**') || normalized.startsWith('openspec/') || normalized.startsWith('openspec/**');
}

function listsBothSpecAndApp(files) {
  let app = false;
  let spec = false;
  for (const file of files || []) {
    if (isAppPath(file)) app = true;
    if (isSpecFolderPath(file)) spec = true;
  }
  return app && spec;
}

function pathInWriteScopes(file, writeScopes) {
  const target = normalizeRepoPath(file);
  if (!target) return false;
  const scopes = Array.isArray(writeScopes) ? writeScopes : [];
  for (const scope of scopes) {
    const normalized = normalizeRepoPath(scope);
    if (!normalized) continue;
    if (normalized === target) return true;
    if (normalized.endsWith('/**')) {
      const prefix = normalized.slice(0, -3);
      if (target === prefix || target.startsWith(prefix + '/')) return true;
    } else if (normalized.endsWith('/*')) {
      const prefix = normalized.slice(0, -2);
      const rest = target.startsWith(prefix + '/') ? target.slice(prefix.length + 1) : '';
      if (rest && !rest.includes('/')) return true;
    }
  }
  return false;
}

function taskFileSet(task) {
  const all = []
    .concat((task && task.files) || [], (task && task.specFiles) || [], (task && task.appFiles) || [])
    .map((file) => normalizeRepoPath(file))
    .filter(Boolean);
  return new Set(all);
}

function taskReaches(tasks, startId, targetId) {
  const byId = new Map(tasks.map((task) => [String(task.id), task]));
  const seen = new Set();
  const stack = [String(startId)];
  while (stack.length > 0) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    const task = byId.get(id);
    const deps = task && Array.isArray(task.dependsOn) ? task.dependsOn : [];
    for (const dep of deps) {
      if (String(dep) === String(targetId)) return true;
      stack.push(String(dep));
    }
  }
  return false;
}

function tasksAreOrdered(tasks, left, right) {
  return taskReaches(tasks, left.id, right.id) || taskReaches(tasks, right.id, left.id);
}

function validateTaskFileLists(tasks, writeScopes) {
  const list = Array.isArray(tasks) ? tasks : [];
  const scopes = Array.isArray(writeScopes) ? writeScopes : [];
  for (const task of list) {
    const id = task && task.id ? task.id : '(unnamed)';
    const files = (task && task.files) || [];
    if (listsBothSpecAndApp(files)) {
      return 'task "' + id + '" lists spec-folder paths and app/** paths in one file list; they are different lists';
    }
    if (scopes.length === 0) continue;
    const combined = files.concat((task && task.specFiles) || [], (task && task.appFiles) || []);
    for (const file of combined) {
      if (!pathInWriteScopes(file, scopes)) {
        const label = normalizeRepoPath(file) || file;
        return 'task "' + id + '" file "' + label + '" is outside the implementing step writeScopes';
      }
    }
  }
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      if (tasksAreOrdered(list, list[i], list[j])) continue;
      const left = taskFileSet(list[i]);
      let shared = '';
      for (const file of taskFileSet(list[j])) {
        if (left.has(file)) {
          shared = file;
          break;
        }
      }
      if (shared) return 'parallel tasks "' + list[i].id + '" and "' + list[j].id + '" share "' + shared + '"';
    }
  }
  return null;
}

function productionPathsOutsideTaskList(paths, tasks) {
  const allowed = new Set();
  for (const task of tasks || []) {
    for (const file of taskFileSet(task)) allowed.add(file);
  }
  const outside = [];
  for (const cited of paths || []) {
    const normalized = normalizeRepoPath(cited);
    if (normalized && !allowed.has(normalized)) outside.push(normalized);
  }
  return outside;
}

function splitMarkdownCells(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed.startsWith('|')) return [];
  const cells = trimmed.split('|').map((cell) => cell.trim());
  if (cells.length && cells[0] === '') cells.shift();
  if (cells.length && cells[cells.length - 1] === '') cells.pop();
  return cells;
}

function isSeparatorRow(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function pathsFromCell(cell) {
  const text = String(cell || '');
  const found = [];
  const pattern = /`([^`]+)`/g;
  let match = pattern.exec(text);
  while (match) {
    const normalized = normalizeRepoPath(match[1]);
    if (normalized && normalized.includes('/')) found.push(normalized);
    match = pattern.exec(text);
  }
  if (found.length > 0) return found;
  return text.split(',').map((part) => normalizeRepoPath(part)).filter((part) => part.includes('/'));
}

function dependsFromCell(cell) {
  const cleaned = String(cell || '').replace(/[`*]/g, '').trim();
  if (!cleaned || cleaned === '—' || cleaned === '-' || cleaned === '–') return [];
  return cleaned.split(/[,|/]/).map((part) => part.trim()).filter((part) => /^[A-Za-z][A-Za-z0-9._-]*$/.test(part));
}

function cellIsComplete(cell) {
  const cleaned = String(cell || '').replace(/[`*[\]]/g, '').trim().toLowerCase();
  return cleaned === 'complete' || cleaned === 'completed' || cleaned === 'done' || cleaned === 'x';
}

function absorbMarkdownTable(block, byId) {
  const rows = [];
  for (const line of block) {
    const cells = splitMarkdownCells(line);
    if (cells.length === 0 || isSeparatorRow(cells)) continue;
    rows.push(cells);
  }
  if (rows.length < 2) return false;
  const headers = rows[0].map((cell) => cell.replace(/[`*]/g, '').trim());
  const idIndex = headers.findIndex((header) => /^id$/i.test(header));
  if (idIndex < 0) return false;
  const dependsIndex = headers.findIndex((header) => /dependson/i.test(header));
  const specIndex = headers.findIndex((header) => /spec files/i.test(header));
  const appIndex = headers.findIndex((header) => /^app files$/i.test(header));
  const filesIndex = headers.findIndex((header, index) => index !== specIndex && index !== appIndex && /files|paths/i.test(header));
  const statusIndex = headers.findIndex((header) => /^(status|done|state)$/i.test(header));
  const sawFiles = specIndex >= 0 || appIndex >= 0 || filesIndex >= 0;
  for (const cells of rows.slice(1)) {
    const id = String(cells[idIndex] || '').replace(/[`*]/g, '').trim();
    if (!id || /^id$/i.test(id)) continue;
    const task = byId.get(id) || { id, dependsOn: [], files: [], specFiles: [], appFiles: [], tracked: false, rowComplete: false };
    if (dependsIndex >= 0) {
      task.dependsOn = dependsFromCell(cells[dependsIndex] || '');
      task.tracked = true;
    }
    if (statusIndex >= 0) task.rowComplete = cellIsComplete(cells[statusIndex] || '');
    if (filesIndex >= 0) {
      const parsed = pathsFromCell(cells[filesIndex] || '');
      if (parsed.length > 0) task.files = parsed;
    }
    if (specIndex >= 0) {
      const parsed = pathsFromCell(cells[specIndex] || '');
      if (parsed.length > 0) task.specFiles = parsed;
    }
    if (appIndex >= 0) {
      const parsed = pathsFromCell(cells[appIndex] || '');
      if (parsed.length > 0) task.appFiles = parsed;
    }
    byId.set(id, task);
  }
  return sawFiles;
}

function parseDecompositionTaskFileLists(markdown) {
  const lines = String(markdown || '').split(/\r?\n/);
  const byId = new Map();
  let hasFileColumn = false;
  let index = 0;
  while (index < lines.length) {
    if (!String(lines[index] || '').trim().startsWith('|')) {
      index += 1;
      continue;
    }
    const block = [];
    while (index < lines.length && String(lines[index] || '').trim().startsWith('|')) {
      block.push(lines[index]);
      index += 1;
    }
    if (absorbMarkdownTable(block, byId)) hasFileColumn = true;
  }
  return { tasks: [...byId.values()], hasFileColumn };
}

function parseDecompositionTasks(markdown) {
  const lines = String(markdown || '').split(/\r?\n/);
  const byId = new Map();
  let index = 0;
  while (index < lines.length) {
    if (!String(lines[index] || '').trim().startsWith('|')) {
      index += 1;
      continue;
    }
    const block = [];
    while (index < lines.length && String(lines[index] || '').trim().startsWith('|')) {
      block.push(lines[index]);
      index += 1;
    }
    absorbMarkdownTable(block, byId);
  }
  return [...byId.values()].filter((task) => task.tracked === true);
}

function taskCoveredByCompletedArtifact(taskId, artifacts) {
  const id = String(taskId);
  const list = Array.isArray(artifacts) ? artifacts : [];
  for (let index = 0; index < list.length; index += 1) {
    const artifact = list[index];
    if (!artifact || artifact.status !== 'completed') continue;
    if (String(artifact.id) === id) return true;
    const taskIds = Array.isArray(artifact.taskIds) ? artifact.taskIds : [];
    for (let taskIndex = 0; taskIndex < taskIds.length; taskIndex += 1) {
      if (String(taskIds[taskIndex]) === id) return true;
    }
  }
  return false;
}

function computeDecompositionReadySet(tasks, artifacts) {
  const list = (Array.isArray(tasks) ? tasks : []).filter((task) => task && task.id && task.tracked !== false);
  const complete = new Set();
  for (let index = 0; index < list.length; index += 1) {
    const task = list[index];
    if (task.rowComplete === true || taskCoveredByCompletedArtifact(task.id, artifacts)) complete.add(String(task.id));
  }
  const ready = [];
  const blocked = [];
  for (let index = 0; index < list.length; index += 1) {
    const task = list[index];
    const id = String(task.id);
    if (complete.has(id)) continue;
    const deps = Array.isArray(task.dependsOn) ? task.dependsOn.map((dep) => String(dep)) : [];
    const waiting = [];
    const seen = new Set();
    for (let depIndex = 0; depIndex < deps.length; depIndex += 1) {
      const dep = deps[depIndex];
      if (!dep || seen.has(dep) || complete.has(dep)) continue;
      seen.add(dep);
      waiting.push(dep);
    }
    if (waiting.length === 0) ready.push(id);
    else blocked.push({ id, waiting_on: waiting });
  }
  return { ready, blocked };
}

function readManifestArtifacts(dir) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'artifact-manifest.json'), 'utf8'));
    return Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
  } catch {
    return [];
  }
}

function readDecompositionReadySet(dir) {
  let markdown = '';
  try {
    markdown = fs.readFileSync(path.join(dir, 'decomposition.md'), 'utf8');
  } catch {
    markdown = '';
  }
  return computeDecompositionReadySet(parseDecompositionTasks(markdown), readManifestArtifacts(dir));
}

function formatDecompositionReadyClause(report, stepsForRows) {
  const source = report && typeof report === 'object' ? report : { ready: [], blocked: [] };
  const stepList = Array.isArray(stepsForRows) ? stepsForRows : [];
  const allow = [];
  for (let index = 0; index < stepList.length; index += 1) {
    const taskIds = stepList[index] && stepList[index].taskIds;
    if (!Array.isArray(taskIds)) continue;
    for (let idIndex = 0; idIndex < taskIds.length; idIndex += 1) {
      if (taskIds[idIndex] != null && String(taskIds[idIndex])) allow.push(String(taskIds[idIndex]));
    }
  }
  const gate = allow.length > 0 ? new Set(allow) : null;
  const ready = (Array.isArray(source.ready) ? source.ready : []).filter((id) => !gate || gate.has(String(id)));
  const blocked = (Array.isArray(source.blocked) ? source.blocked : []).filter((row) => row && (!gate || gate.has(String(row.id))));
  const readyText = ready.length > 0 ? ready.join(', ') : '(none)';
  let text = ' Decomposition ready set: ' + readyText + '.';
  if (blocked.length > 0) {
    const parts = [];
    for (let index = 0; index < blocked.length; index += 1) {
      const row = blocked[index];
      const waiting = Array.isArray(row.waiting_on) ? row.waiting_on.join(', ') : '';
      parts.push(String(row.id) + ' waiting_on ' + waiting);
    }
    text += ' Blocked: ' + parts.join('; ') + '.';
  }
  return text;
}

function decompositionReadyClause(stepsForRows) {
  try {
    return formatDecompositionReadyClause(readDecompositionReadySet(taskDir), stepsForRows);
  } catch {
    return ' Decomposition ready set: (none).';
  }
}

function productionCitationRepoPath(cited) {
  const value = typeof cited === 'string' ? cited.trim() : '';
  if (!value) return null;
  const normalized = value.replace(/\\/g, '/');
  if (path.isAbsolute(normalized)) {
    const fromCwd = path.relative(process.cwd(), normalized);
    if (fromCwd && !fromCwd.startsWith('..') && !path.isAbsolute(fromCwd)) return normalizeRepoPath(fromCwd);
    return normalizeRepoPath(normalized) || normalized;
  }
  const taskResolved = path.resolve(taskDir, normalized);
  const taskRelative = path.relative(taskDir, taskResolved);
  const insideTask = taskRelative !== '' && taskRelative !== '..' && !taskRelative.startsWith('..' + path.sep) && !path.isAbsolute(taskRelative);
  if (insideTask) {
    try {
      if (fs.statSync(taskResolved).isFile()) return null;
    } catch {}
  }
  return normalizeRepoPath(normalized);
}

function implementingStepForTaskIds(taskIds) {
  if (!Array.isArray(steps) || taskIds.length === 0) return null;
  return steps.find((step) => Array.isArray(step && step.taskIds) && taskIds.some((id) => step.taskIds.map((item) => String(item)).includes(String(id)))) || null;
}

function productionWriteListError(entry) {
  const artifactId = entry && entry.id ? entry.id : '(unnamed)';
  const resume = 'Then resume with: /task-continue ' + slug;
  const fail = (detail) => '[chain-team-phases] ' + slug + ': receipt "' + artifactId + '" ' + detail + ' ' + resume;
  try {
    const evidence = entry && Array.isArray(entry.evidencePaths) ? entry.evidencePaths : [];
    const production = [];
    for (const cited of evidence) {
      const repoPath = productionCitationRepoPath(cited);
      if (repoPath) production.push(repoPath);
    }
    if (production.length === 0) return null;
    let markdown = '';
    try {
      markdown = fs.readFileSync(path.join(taskDir, 'decomposition.md'), 'utf8');
    } catch {
      markdown = '';
    }
    const parsed = parseDecompositionTaskFileLists(markdown);
    if (!parsed.hasFileColumn) return null;
    const tasks = parsed.tasks;
    const taskIds = Array.isArray(entry && entry.taskIds) ? entry.taskIds.map((id) => String(id)) : [];
    const step = implementingStepForTaskIds(taskIds);
    const selectedIds = new Set(taskIds);
    if (step && Array.isArray(step.taskIds)) {
      for (const id of step.taskIds) selectedIds.add(String(id));
    }
    const selected = tasks.filter((task) => selectedIds.has(String(task.id)));
    if (selected.length === 0) {
      return fail('cites production paths but decomposition.md has no file list for ' + (taskIds.join(', ') || '(none)') + '. Record the task file list.');
    }
    const writeScopes = step && Array.isArray(step.writeScopes) ? step.writeScopes : [];
    const listError = validateTaskFileLists(selected, writeScopes);
    if (listError) return fail(listError + '.');
    const owned = selected.filter((task) => taskIds.includes(String(task.id)));
    const citedAgainst = owned.length > 0 ? owned : selected;
    const outside = productionPathsOutsideTaskList(production, citedAgainst);
    if (outside.length > 0) {
      const ids = taskIds.length > 0 ? taskIds.join(', ') : citedAgainst.map((task) => task.id).join(', ');
      return fail('cites production path "' + outside[0] + '", which is not on the decomposition file list for ' + ids + '.');
    }
    return null;
  } catch (error) {
    return fail('production file-list check failed (' + (error && error.message ? error.message : error) + ').');
  }
}

// A2: a `completed` receipt must cite evidence the harness can inspect. Order is
// the message order — the first failing predicate wins, so the operator sees one
// actionable line. `authoritativePaths[]` stays task-dir-relative; external
// references belong in `evidencePaths[]`. The task-folder checks below stay in
// place. A later production evidencePaths check uses the decomposition file list
// only when that list column exists.
function validateCompletedArtifact(entry) {
  const artifactId = entry && entry.id ? entry.id : '(unnamed)';
  const entryStatus = entry && entry.status;
  if (entryStatus !== 'completed') {
    return `[chain-team-phases] ${slug}: receipt "${artifactId}" has receipt.outcome "completed" but entry status "${entryStatus}". Make entry.status and receipt.outcome agree, then resume with: /task-continue ${slug}`;
  }
  const authoritativePaths = entry && Array.isArray(entry.authoritativePaths) ? entry.authoritativePaths : [];
  if (authoritativePaths.length === 0) {
    return `[chain-team-phases] ${slug}: receipt "${artifactId}" is "completed" but authoritativePaths[] is empty. Record at least one file you produced under .ai.local/team/tasks/${slug}/, then resume with: /task-continue ${slug}`;
  }
  for (const cited of authoritativePaths) {
    const value = typeof cited === 'string' ? cited.trim() : '';
    const resolvedPath = value ? path.resolve(taskDir, value) : taskDir;
    const relative = path.relative(taskDir, resolvedPath);
    const escapes = !value || path.isAbsolute(value) || relative === '' || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
    if (escapes) {
      return `[chain-team-phases] ${slug}: receipt "${artifactId}" cites "${value}", which resolves outside .ai.local/team/tasks/${slug}/ (relative: "${relative}"). Cite a task-relative path; keep external references in evidencePaths[]. Then resume with: /task-continue ${slug}`;
    }
    let stat = null;
    try { stat = fs.statSync(resolvedPath); } catch {}
    if (!stat || !stat.isFile()) {
      return `[chain-team-phases] ${slug}: receipt "${artifactId}" cites "${value}" but no such file exists under .ai.local/team/tasks/${slug}/. Write the file, then resume with: /task-continue ${slug}`;
    }
    if (/\.md[c]?$/i.test(value)) {
      let content = '';
      try { content = fs.readFileSync(resolvedPath, 'utf8'); } catch {}
      if (!/\S/.test(content)) {
        return `[chain-team-phases] ${slug}: receipt "${artifactId}" is "completed" but authoritative path "${value}" has no non-whitespace content. Produce the artifact, then resume with: /task-continue ${slug}`;
      }
    }
  }
  const productionListError = productionWriteListError(entry);
  if (productionListError) return productionListError;
  return null;
}

function readBoundReceiptOutcome(agent, step, resolved) {
  if (!agent || !resolved) return { outcome: null, receiptRequired: false };
  const manifestPath = path.join(taskDir, 'artifact-manifest.json');
  const expectedOutputId = artifactOutputIdFor(step, agent);
  if (!fs.existsSync(manifestPath)) {
    // A1: absent manifest + a parsed modern pipeline denies silent advancement.
    // Legacy/step-less pipelines keep their previous behaviour (legacyFlow owns them).
    if (!(Array.isArray(steps) && steps.length > 0)) return { outcome: null, receiptRequired: false };
    const seeded = writeSkeletonManifest(manifestPath);
    const stepIndex = typeof resolved.entry.stepIndex === 'number' ? resolved.entry.stepIndex : 0;
    if (seeded) {
      return { outcome: null, receiptRequired: true, stallMessage: `[chain-team-phases] ${slug}: artifact-manifest.json is missing and the skeleton could not be written (${seeded}). Create it with "node .ai.local/scripts/manifest.mjs init --slug ${slug}", then merge the receipt for artifactOutputId "${expectedOutputId}" with "node .ai.local/scripts/manifest.mjs upsert --slug ${slug} --id ${expectedOutputId} --producer ${agent} --outcome completed --paths <artifact>.md" (whole-file merge; never patch the JSON), then resume with: /task-continue ${slug}` };
    }
    return { outcome: null, receiptRequired: true, stallMessage: `[chain-team-phases] ${slug}: no artifact-manifest.json for step ${stepIndex} (${agent}). Wrote a skeleton {schemaVersion:1, slug, artifacts:[]}. Expected artifactOutputId "${expectedOutputId}". Write the artifact, then merge its receipt with "node .ai.local/scripts/manifest.mjs upsert --slug ${slug} --id ${expectedOutputId} --producer ${agent} --outcome completed --paths <artifact>.md" (whole-file merge; never patch the JSON), then resume with: /task-continue ${slug}` };
  }
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    // Guard: the schema key is `artifacts` (see agent-artifact-contracts.md). A top-level
    // `entries` key is a silent bug — producer wrote to a wrong field, hook would not
    // see the receipt, and the step hangs in `awaiting_artifact_receipt`. Warn loudly.
    if (manifest && typeof manifest === 'object' && !Array.isArray(manifest.artifacts) && Array.isArray(manifest.entries)) {
      process.stderr.write(`WARNING: ${manifestPath} has top-level "entries" but no "artifacts" array; reading only "artifacts" per schema. The producer likely upserted into the wrong key. See agent-artifact-contracts.md (Schema field name).` + '\n');
    } else if (manifest && typeof manifest === 'object' && Array.isArray(manifest.entries) && Array.isArray(manifest.artifacts)) {
      process.stderr.write(`WARNING: ${manifestPath} has both "artifacts" and "entries" keys; reading only "artifacts" per schema. Foreign "entries" content is ignored.` + '\n');
    }
    const artifacts = Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
    const attemptStartedAt = Date.parse(resolved.entry.startedAt);
    // Pre-scan: warn on the silent-bug classes the filter below would otherwise drop.
    // A receipt with a non-matching attemptId is dropped silently; without this warning,
    // the step hangs in `awaiting_artifact_receipt` with no signal of why. Same for
    // receipts whose terminal timestamp is older than the active attempt (stale retry).
    const activeIds = new Set(Object.keys(status.activeAttempts || {}));
    for (const entry of artifacts) {
      if (!entry || entry.producer !== agent || !entry.receipt || typeof entry.receipt.outcome !== 'string') continue;
      const rid = entry.receipt.attemptId;
      if (typeof rid === 'string' && rid !== resolved.attemptId && !activeIds.has(rid)) {
        process.stderr.write(`WARNING: ${manifestPath} receipt for producer "${agent}" id "${entry.id}" carries attemptId "${rid}" that does not match the active attempt "${resolved.attemptId}". The receipt is being dropped; step will hang in \`awaiting_artifact_receipt\` unless the producer retries. Common cause: agent reused an attemptId from a prior failed attempt. See agent-artifact-contracts.md (Receipt binding).` + '\n');
      }
      const terminalAt = Date.parse(entry.timestamps?.completedAt || entry.timestamps?.updatedAt || '');
      if (Number.isFinite(attemptStartedAt) && Number.isFinite(terminalAt) && terminalAt < attemptStartedAt) {
        process.stderr.write(`WARNING: ${manifestPath} receipt for producer "${agent}" id "${entry.id}" has timestamps.completedAt older than the active attempt's startedAt. Likely a stale receipt from a previous attempt; it is being dropped. See agent-artifact-contracts.md (Receipt binding).` + '\n');
      }
    }
    const owned = artifacts
      .filter((entry) => {
        if (!entry || entry.producer !== agent || !entry.receipt || typeof entry.receipt.outcome !== 'string') return false;
        const boundByAttempt = typeof entry.receipt.attemptId === 'string' && entry.receipt.attemptId === resolved.attemptId;
        const boundByOutput = entry.receipt.attemptId == null && entry.id === expectedOutputId;
        if (!boundByAttempt && !boundByOutput) return false;
        const terminalAt = Date.parse(entry.timestamps?.completedAt || entry.timestamps?.updatedAt || '');
        return Number.isFinite(terminalAt) && (!Number.isFinite(attemptStartedAt) || terminalAt >= attemptStartedAt);
      })
      .sort((a, b) => {
        const ta = Date.parse(a.timestamps?.completedAt || a.timestamps?.updatedAt || 0) || 0;
        const tb = Date.parse(b.timestamps?.completedAt || b.timestamps?.updatedAt || 0) || 0;
        return tb - ta;
      });
    // Bonus: warn if the active attempt's receipts all lack attemptId in a non-parallel step.
    // The orchestrator always provides attemptId, so a missing one means the agent dropped it
    // (model output, JSON.stringify omission, etc.). boundByOutput still binds the receipt by
    // expectedOutputId, so this is not fatal — but it is a contract violation worth flagging.
    if (owned.length > 0 && owned[0].receipt.attemptId == null && !(step && step.parallel && Array.isArray(getStepAgents(step)) && getStepAgents(step).length > 1)) {
      process.stderr.write(`WARNING: ${manifestPath} receipt for producer "${agent}" id "${owned[0].id}" lacks entry.receipt.attemptId on a non-parallel step. The receipt is bound by output-id fallback; the agent should always include the attemptId the orchestrator provides. See agent-artifact-contracts.md (Receipt binding).` + '\n');
    }
    const outcome = owned[0]?.receipt?.outcome || null;
    const bound = owned[0];
    if (bound && typeof bound.status === 'string' && !ARTIFACT_STATUSES.includes(bound.status)) {
      const expected = RECEIPT_OUTCOME_STATUS[bound.receipt.outcome] || 'blocked';
      return { outcome: null, receiptRequired: true, stallMessage: `[chain-team-phases] ${slug}: receipt "${bound.id}" has artifact status "${bound.status}", which is not one of ${ARTIFACT_STATUSES.join(' | ')}. A receipt outcome is not a status — rewrite the entry with "node .ai.local/scripts/manifest.mjs upsert --slug ${slug} --id ${bound.id} --producer ${agent} --status ${expected} --outcome ${bound.receipt.outcome} --paths <artifact>.md", then resume with: /task-continue ${slug}` };
    }
    if (outcome === 'completed') {
      const stallMessage = validateCompletedArtifact(owned[0]);
      if (stallMessage) return { outcome: null, receiptRequired: true, stallMessage };
    }
    return { outcome, receiptRequired: true };
  } catch {
    return { outcome: null, receiptRequired: false };
  }
}
function reconcileStatusFromManifest(agent, step, resolved) {
  const terminal = new Set(['completed', 'blocked', 'changes_requested', 'validation_failed']);
  artifactStallMessage = null;
  const { outcome, receiptRequired, stallMessage } = readBoundReceiptOutcome(agent, step, resolved);
  if (terminal.has(outcome)) {
    status.state = outcome;
    return outcome;
  }
  if (receiptRequired) {
    artifactStallMessage = stallMessage || null;
    status.state = 'awaiting_artifact_receipt';
    status.phase = 'blocked';
    return status.state;
  }
  if (terminal.has(status.state)) return status.state;
  // Host reported subagent completed and no blocking receipt → treat as completed for metrics/advance.
  if (hookInput.status === 'completed') {
    status.state = 'completed';
    return 'completed';
  }
  return status.state;
}

function finishActiveAttempt(forced) {
  const resolved = forced || resolvedAttempt(); if (!resolved) return null;
  const durationMs = Date.parse(now) - Date.parse(resolved.entry.startedAt);
  const outcome = ['completed', 'blocked', 'changes_requested', 'validation_failed'].includes(status.state) ? status.state : 'unknown';
  appendMetric({ type: 'attempt_finished', at: now, attemptId: resolved.attemptId, outcome, durationMs: Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : null, retryAfterFix: status.retryAfterFix || null, source: resolved.source || 'hook', attributionConfidence: resolved.confidence, ...(hookInput.usage && typeof hookInput.usage === 'object' ? { usage: hookInput.usage } : {}) });
  const active = { ...(status.activeAttempts || {}) }; delete active[resolved.attemptId]; status.activeAttempts = active; status.lastCompletedAttempt = { attemptId: resolved.attemptId, completedAt: now }; return { ...resolved, outcome };
}
function missingConsumerArtifacts() {
  const file = path.join(process.cwd(), '.ai.local', 'pipeline-gates.json');
  if (!fs.existsSync(file)) return [];
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return []; }
  const required = Array.isArray(parsed && parsed.requireArtifacts) ? parsed.requireArtifacts : [];
  const ids = required.filter((id) => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id));
  if (ids.length === 0) return [];
  let manifest = { artifacts: [] };
  try { manifest = JSON.parse(fs.readFileSync(path.join(taskDir, 'artifact-manifest.json'), 'utf8')); } catch {}
  const done = new Set(
    (manifest.artifacts || [])
      .filter((artifact) => artifact && artifact.status === 'completed' && ids.includes(artifact.id))
      .map((artifact) => artifact.id),
  );
  return ids.filter((id) => !done.has(id));
}
function completePipeline(statusPatch) {
  const missing = missingConsumerArtifacts();
  if (missing.length > 0) {
    writeStatus({ ...statusPatch, phase: 'blocked', state: 'blocked', currentAgent: null, awaitingHumanGate: false });
    out(`Pipeline blocked for "${slug}": .ai.local/pipeline-gates.json requireArtifacts missing completed receipt(s): ${missing.join(', ')}.`);
    process.exit(0);
  }
  // task_completed is written only on this branch. A missing receipt blocks
  // above and must not be counted as a finished task.
  status.state = 'completed';
  completeTaskMetrics();
  writeStatus(statusPatch);
  out(`Pipeline complete for "${slug}". Run /technical-retro ${slug}.`);
  process.exit(0);
}
function beginHumanGate() { const eventId = `${status.metricsRunId || slug}:gate:${Date.now()}`; appendMetric({ eventId, type: 'human_gate_started', at: now, source: 'hook', attributionConfidence: 'high' }); status.activeHumanGateEventId = eventId; }
function endHumanGateIfResumed() {
  if (!status.activeHumanGateEventId || status.awaitingHumanGate || status.state === 'awaiting_approval') return;
  appendMetric({ type: 'human_gate_ended', at: now, gateStartedEventId: status.activeHumanGateEventId, source: 'hook', attributionConfidence: 'high' });
  delete status.activeHumanGateEventId;
}
function completeTaskMetrics() {
  // Two hook processes can both enter completion before either writes the
  // event. The metrics lock serializes them; the second sees the first write.
  mutateMetrics((metrics) => {
    if (metrics.events.some((event) => event && event.type === 'task_completed')) return;
    metrics.events.push({
      eventId: `${metrics.task.runId}:${Date.now()}:${Math.random().toString(16).slice(2)}`,
      type: 'task_completed',
      at: now,
      outcome: status.state === 'completed' ? 'completed' : 'unknown',
      source: 'hook',
      attributionConfidence: 'high',
    });
  });
}
function recordSkippedStep(step, stepIndex) {
  for (const agent of getStepAgents(step)) {
    const runId = status.metricsRunId || `${slug}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    status.metricsRunId = runId;
    const attempt = nextAttemptOrdinal(stepIndex, agent);
    appendMetric({ type: 'attempt_skipped', at: now, attemptId: `${runId}:step-${stepIndex}:${agent}:attempt-${attempt}`, stepIndex, stepLabel: step.label || null, agent, role: roleFor(agent), attempt, outcome: 'skipped', source: 'hook', attributionConfidence: 'high' });
  }
}

// Living task files and the hook ledger stay put. A completed entry's other markdown is the body that leaves the default read.
const CLOSED_BODY_KEEP = new Set([
  'brief.md',
  'decomposition.md',
  'goal.md',
  'prompt.md',
  'prompt-log.md',
  'pipeline.json',
  'implementation.md',
  '.memlog.md',
  'focus.md',
  'status.json',
  'metrics.json',
  'artifact-manifest.json',
  'overlay-scope.json',
]);

function closedMarkdownBody(dir, cited) {
  if (typeof cited !== 'string') return null;
  const value = cited.trim();
  if (!value || path.isAbsolute(value)) return null;
  const resolved = path.resolve(dir, value);
  const relative = path.relative(dir, resolved);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) return null;
  const normalized = relative.split(path.sep).join('/');
  if (!/\.md$/i.test(normalized) || normalized.startsWith('archive/')) return null;
  const base = normalized.slice(normalized.lastIndexOf('/') + 1);
  if (CLOSED_BODY_KEEP.has(base) || CLOSED_BODY_KEEP.has(normalized)) return null;
  return { resolved, base };
}

function archiveClosedBody(dir, date, id, body) {
  const archiveDir = path.join(dir, 'archive', date);
  fs.mkdirSync(archiveDir, { recursive: true });
  let name = body.base;
  let destination = path.join(archiveDir, name);
  if (fs.existsSync(destination)) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id)) return null;
    name = id + '--' + body.base;
    destination = path.join(archiveDir, name);
  }
  if (fs.existsSync(destination)) return null;
  fs.renameSync(body.resolved, destination);
  return 'archive/' + date + '/' + name;
}

function appendMemlogEvent(dir, text) {
  const memlogPath = path.join(dir, '.memlog.md');
  const line = '- `event`: ' + text + '\n';
  let existing = '';
  try { existing = fs.readFileSync(memlogPath, 'utf8'); } catch { existing = ''; }
  if (existing.includes(text)) return existing;
  const prefix = existing.length > 0 && !existing.endsWith('\n') ? '\n' : '';
  fs.appendFileSync(memlogPath, prefix + line);
  return existing + prefix + line;
}

function writeJsonFile(filePath, value) {
  const temporary = filePath + '.' + String(process.pid) + '.tmp';
  const fd = fs.openSync(temporary, 'w');
  try {
    fs.writeSync(fd, JSON.stringify(value, null, 2) + '\n');
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temporary, filePath);
}

function compactClosedManifestBodies(dir, closedOn) {
  const date = typeof closedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(closedOn)
    ? closedOn
    : new Date().toISOString().slice(0, 10);
  const manifestPath = path.join(dir, 'artifact-manifest.json');
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch {
    return { moved: [] };
  }
  const slugBefore = manifest.slug;
  const artifacts = Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
  let memlog = '';
  try { memlog = fs.readFileSync(path.join(dir, '.memlog.md'), 'utf8'); } catch { memlog = ''; }
  let manifestChanged = false;
  const moved = [];
  for (let index = 0; index < artifacts.length; index += 1) {
    const entry = artifacts[index];
    if (!entry || entry.status !== 'completed' || typeof entry.id !== 'string' || !entry.id) continue;
    const marker = 'closed manifest artifact ' + entry.id + ';';
    if (memlog.includes(marker)) continue;
    const cited = Array.isArray(entry.authoritativePaths) ? entry.authoritativePaths.slice() : [];
    const relocated = [];
    for (let pathIndex = 0; pathIndex < cited.length; pathIndex += 1) {
      const body = closedMarkdownBody(dir, cited[pathIndex]);
      if (!body) continue;
      let stat = null;
      try { stat = fs.statSync(body.resolved); } catch { stat = null; }
      if (!stat || !stat.isFile()) continue;
      let content = '';
      try { content = fs.readFileSync(body.resolved, 'utf8'); } catch { content = ''; }
      if (!/\S/.test(content)) continue;
      const archived = archiveClosedBody(dir, date, entry.id, body);
      if (!archived) continue;
      cited[pathIndex] = archived;
      relocated.push(archived);
      moved.push(archived);
      manifestChanged = true;
    }
    if (relocated.length > 0) entry.authoritativePaths = cited;
    let archiveHint = relocated.length > 0 ? 'archive/' + date + '/' : '';
    if (!archiveHint) {
      for (let pathIndex = 0; pathIndex < cited.length; pathIndex += 1) {
        const value = typeof cited[pathIndex] === 'string' ? cited[pathIndex].trim() : '';
        const match = /^archive\/\d{4}-\d{2}-\d{2}\//.exec(value);
        if (match) {
          archiveHint = match[0];
          break;
        }
      }
    }
    const text = archiveHint
      ? 'closed manifest artifact ' + entry.id + '; body archived under ' + archiveHint
      : 'closed manifest artifact ' + entry.id + '; no bulky markdown body moved';
    memlog = appendMemlogEvent(dir, text);
  }
  if (manifest.slug !== slugBefore) manifest.slug = slugBefore;
  if (manifestChanged) writeJsonFile(manifestPath, manifest);
  return { moved };
}

function projectResumeArtifact(entry) {
  if (!entry || typeof entry !== 'object') return entry;
  if (entry.status !== 'completed') return entry;
  return {
    id: entry.id,
    status: entry.status,
    authoritativePaths: Array.isArray(entry.authoritativePaths) ? entry.authoritativePaths : [],
  };
}

function defaultResumeRead(dir) {
  const chunks = [];
  try { chunks.push(fs.readFileSync(path.join(dir, 'focus.md'), 'utf8')); } catch {}
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'artifact-manifest.json'), 'utf8'));
    const artifacts = Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
    const projected = [];
    for (let index = 0; index < artifacts.length; index += 1) {
      projected.push(projectResumeArtifact(artifacts[index]));
    }
    chunks.push(JSON.stringify({ slug: manifest.slug, artifacts: projected }));
  } catch {}
  try { chunks.push(fs.readFileSync(path.join(dir, '.memlog.md'), 'utf8')); } catch {}
  return chunks.join('\n');
}

function archiveIndexLine(dir) {
  const root = path.join(dir, 'archive');
  let names = [];
  try { names = fs.readdirSync(root); } catch { names = []; }
  const dates = [];
  for (let index = 0; index < names.length; index += 1) {
    const name = names[index];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(name)) continue;
    let stat = null;
    try { stat = fs.statSync(path.join(root, name)); } catch { stat = null; }
    if (stat && stat.isDirectory()) dates.push(name);
  }
  dates.sort();
  if (dates.length === 0) return '- archive index: (none)';
  const parts = [];
  for (let index = 0; index < dates.length; index += 1) parts.push('archive/' + dates[index] + '/');
  return '- archive index: ' + parts.join(', ');
}

function focusDigestMarkdown(dir, statusSnapshot) {
  const snapshot = statusSnapshot && typeof statusSnapshot === 'object' ? statusSnapshot : {};
  const slugValue = typeof snapshot.slug === 'string' ? snapshot.slug : '';
  const stepIndex = Number.isInteger(snapshot.pipelineIndex) ? snapshot.pipelineIndex : 0;
  const incomplete = [];
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'artifact-manifest.json'), 'utf8'));
    const artifacts = Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
    for (let index = 0; index < artifacts.length; index += 1) {
      const artifact = artifacts[index];
      if (!artifact || artifact.status === 'completed') continue;
      const id = typeof artifact.id === 'string' ? artifact.id : '(no id)';
      const cited = Array.isArray(artifact.authoritativePaths) ? artifact.authoritativePaths : [];
      const paths = [];
      for (let pathIndex = 0; pathIndex < cited.length; pathIndex += 1) {
        if (typeof cited[pathIndex] === 'string') paths.push(cited[pathIndex]);
      }
      incomplete.push({ id, paths });
    }
  } catch {}
  let lastEvent = '(none)';
  try {
    const raw = fs.readFileSync(path.join(dir, '.memlog.md'), 'utf8');
    const lines = raw.split(/\r?\n/);
    const tickEvent = /`event`:\s*(.*)$/;
    const bareEvent = /(?:^|\s)event:\s*(.*)$/;
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const line = lines[index];
      let matched = tickEvent.exec(line);
      if (!matched) matched = bareEvent.exec(line);
      if (matched && matched[1].trim()) {
        lastEvent = matched[1].trim();
        break;
      }
    }
  } catch {}
  let nextGate = 'none';
  if (snapshot.awaitingHumanGate === true || snapshot.state === 'awaiting_approval') {
    nextGate = 'human gate — /task-continue ' + slugValue;
  } else {
    try {
      const pipeline = JSON.parse(fs.readFileSync(path.join(dir, 'pipeline.json'), 'utf8'));
      const steps = Array.isArray(pipeline.steps) ? pipeline.steps : [];
      const gates = Array.isArray(pipeline.humanGates) ? pipeline.humanGates : [];
      for (let index = stepIndex; index < steps.length; index += 1) {
        const step = steps[index];
        const agents = !step ? [] : (Array.isArray(step.agent) ? step.agent : [step.agent]);
        let hit = '';
        for (let agentIndex = 0; agentIndex < agents.length; agentIndex += 1) {
          const agent = agents[agentIndex];
          if (typeof agent === 'string' && gates.indexOf('after:' + agent) !== -1) {
            hit = agent;
            break;
          }
        }
        if (hit) {
          const stepId = step && typeof step.id === 'string' ? step.id : 'step-' + String(index);
          nextGate = 'after:' + hit + ' (step ' + stepId + ', index ' + String(index) + ')';
          break;
        }
      }
    } catch {}
  }
  const pathLines = [];
  if (incomplete.length === 0) pathLines.push('  - (none)');
  else {
    for (let index = 0; index < incomplete.length; index += 1) {
      const item = incomplete[index];
      if (item.paths.length === 0) pathLines.push('  - ' + item.id + ': (none)');
      else {
        for (let pathIndex = 0; pathIndex < item.paths.length; pathIndex += 1) {
          pathLines.push('  - ' + item.id + ': ' + item.paths[pathIndex]);
        }
      }
    }
  }
  let readyLine = '- decomposition ready set: (none)';
  try {
    const report = readDecompositionReadySet(dir);
    const ids = Array.isArray(report.ready) ? report.ready : [];
    readyLine = '- decomposition ready set: ' + (ids.length > 0 ? ids.join(', ') : '(none)');
  } catch {
    readyLine = '- decomposition ready set: (none)';
  }
  const head = [
    '# focus.md',
    '',
    'View only. `status.json`, `metrics.json`, `artifact-manifest.json`, and `.memlog.md` stay the system of record.',
    '',
    '- slug: ' + slugValue,
    '- pipeline step index: ' + String(stepIndex),
    readyLine,
    archiveIndexLine(dir),
    '- incomplete authoritative paths:',
  ];
  const tail = [
    '- last memlog event: ' + lastEvent,
    '- next gate: ' + nextGate,
  ];
  let pathBudget = 99 - head.length - tail.length;
  if (pathBudget < 1) pathBudget = 1;
  let kept = pathLines;
  if (pathLines.length > pathBudget) {
    const room = pathBudget - 1;
    kept = pathLines.slice(0, room);
    const omitted = pathLines.length - kept.length;
    kept.push('  - (' + String(omitted) + ' lines omitted to stay under 100)');
  }
  return head.concat(kept, tail).join('\n') + '\n';
}

function writeFocusDigest() {
  const focusPath = path.join(taskDir, 'focus.md');
  const temporary = focusPath + '.' + String(process.pid) + '.' + String(Date.now()) + '.tmp';
  try {
    const markdown = focusDigestMarkdown(taskDir, status);
    const fd = fs.openSync(temporary, 'w');
    try {
      fs.writeSync(fd, markdown);
      try { fs.fsyncSync(fd); } catch {}
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temporary, focusPath);
  } catch {
    try { fs.unlinkSync(temporary); } catch {}
  }
}

function writeStatus(next) {
  status = { ...status, ...next, slug, updatedAt: now };
  const temporary = `${statusPath}.${process.pid}.${Date.now()}.tmp`;
  // Open + write + fsync + rename so the durable file lands on disk before
  // the orchestrator reads it. Closes the race window where a subagent that
  // completed milliseconds before writeStatus() could otherwise invoke the
  // next step on a stale status (in particular the human-gate write).
  const fd = fs.openSync(temporary, 'w');
  try {
    fs.writeSync(fd, JSON.stringify(status, null, 2) + '\n');
    try { fs.fsyncSync(fd); } catch {}
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temporary, statusPath);
  // Closed bodies move after the checkpoint lands. A compaction miss must not roll status.json back.
  try { compactClosedManifestBodies(taskDir, now.slice(0, 10)); } catch {}
  // focus.md is a view of this checkpoint. It is written after status.json
  // lands so a digest failure cannot roll the checkpoint back.
  writeFocusDigest();
}

function out(message) {
  process.stdout.write(JSON.stringify({ followup_message: message }));
}

// The stall text always reaches stderr so a second, different rejection is never
// silent; `out()` fires only when the stop enters the stall, so the follow-up
// message cannot loop.
function emitArtifactStall(message, announce) {
  if (message) process.stderr.write(message + '\n');
  if (message && announce) out(message);
  else process.stdout.write('{}');
}

function readArtifact(name) {
  const p = path.join(taskDir, name);
  if (!fs.existsSync(p)) return '';
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return '';
  }
}

function getStepAgents(step) {
  if (!step) return [];
  return Array.isArray(step.agent) ? step.agent : [step.agent];
}

function skipIfMatches(skipIf, dir) {
  if (!skipIf) return false;
  if (skipIf === 'debugger.fixed') {
    const text = readArtifact('debug-report.md');
    return /fixApplied:\s*true/i.test(text) || /\*\*Fix applied:\*\*\s*true/i.test(text);
  }
  if (skipIf === 'ci-investigator.resolved') {
    const text = readArtifact('ci-report.md');
    return /fixApplied:\s*true/i.test(text) || /## Verdict\s*\nPASS/i.test(text);
  }
  return false;
}

function findNextExecutableStep(steps, startIdx, dir) {
  for (let i = startIdx; i < steps.length; i++) {
    if (!skipIfMatches(steps[i].skipIf, dir)) return { step: steps[i], index: i };
    recordSkippedStep(steps[i], i);
  }
  return null;
}

// --- Parallel scheduling & conflict model (mirrors _shared/core/agent-team/plan-graph.md) ---
function isGraphMode() { return steps.some((step) => step && Array.isArray(step.dependsOn)); }
function graphSlotKey(stepIndex, agent) { return `${stepIndex}:${agent}`; }
function readJoinedSlots() { return { ...(status.joinedSlots || {}) }; }
function isSlotSatisfied(stepIndex, agent) { return Boolean((status.joinedSlots || {})[graphSlotKey(stepIndex, agent)]); }
function resolveStepIndex(dep) {
  for (let i = 0; i < steps.length; i += 1) if (steps[i] && steps[i].id === dep) return i;
  for (let i = 0; i < steps.length; i += 1) {
    const ids = Array.isArray(steps[i]?.taskIds) ? steps[i].taskIds : [];
    if (ids.includes(dep)) return i;
  }
  return -1;
}
function isStepSkipped(stepIndex) {
  if (Array.isArray(status.skippedSteps) && status.skippedSteps.includes(stepIndex)) return true;
  return skipIfMatches(steps[stepIndex]?.skipIf, taskDir);
}
function isStepSatisfied(stepIndex) {
  const step = steps[stepIndex];
  if (!step) return false;
  if (isStepSkipped(stepIndex)) return true;
  return getStepAgents(step).every((agent) => isSlotSatisfied(stepIndex, agent));
}
function pendingStepIndexes() { return steps.map((_, index) => index).filter((index) => !isStepSatisfied(index)); }
function unsatisfiedAgents(stepIndex) {
  const step = steps[stepIndex];
  if (!step) return [];
  return getStepAgents(step).filter((agent) => !isSlotSatisfied(stepIndex, agent));
}
function declaredScopes(step) {
  return Array.isArray(step?.writeScopes) ? step.writeScopes.filter((scope) => typeof scope === 'string' && scope.length > 0) : [];
}
function normalizeScope(scope) { return String(scope).replace(/\/+$/, ''); }
function scopesOverlap(left, right) {
  const a = normalizeScope(left); const b = normalizeScope(right);
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}
function stepsConflict(leftIndex, rightIndex) {
  if (leftIndex === rightIndex) return true;
  const leftStep = steps[leftIndex]; const rightStep = steps[rightIndex];
  const leftAgents = getStepAgents(leftStep); const rightAgents = getStepAgents(rightStep);
  if (leftAgents.some((agent) => rightAgents.includes(agent))) return true;
  const leftOutputs = new Set(leftAgents.map((agent) => artifactOutputIdFor(leftStep, agent)));
  if (rightAgents.some((agent) => leftOutputs.has(artifactOutputIdFor(rightStep, agent)))) return true;
  // An undeclared scope is unknown, and an unknown unit conflicts with everything (safe default).
  const leftScopes = declaredScopes(leftStep); const rightScopes = declaredScopes(rightStep);
  if (leftScopes.length === 0 || rightScopes.length === 0) return true;
  for (const a of leftScopes) for (const b of rightScopes) if (scopesOverlap(a, b)) return true;
  return false;
}
function selectWave(candidates) {
  const wave = []; const deferred = [];
  for (const index of candidates) {
    if (wave.every((chosen) => !stepsConflict(chosen, index))) wave.push(index);
    else deferred.push(index);
  }
  return { wave, deferred };
}
function invalidateFrom(stepIndex, preserveStepIndex) {
  const remove = new Set([stepIndex]);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < steps.length; i += 1) {
      if (remove.has(i)) continue;
      const deps = Array.isArray(steps[i]?.dependsOn) ? steps[i].dependsOn : [];
      if (deps.some((dep) => { const j = resolveStepIndex(dep); return j >= 0 && remove.has(j); })) { remove.add(i); changed = true; }
    }
  }
  // Preserve the requesting step's satisfied slots so a sibling is never re-invoked.
  if (Number.isInteger(preserveStepIndex)) remove.delete(preserveStepIndex);
  const slots = readJoinedSlots();
  const removedAgents = new Set();
  for (const key of Object.keys(slots)) {
    const index = Number(key.split(':')[0]);
    if (remove.has(index)) { removedAgents.add(slots[key].agent); delete slots[key]; }
  }
  status.joinedSlots = slots;
  status.parallelCompleted = (status.parallelCompleted || []).filter((agent) => !removedAgents.has(agent));
  return remove;
}
function computeReadySteps() {
  if (!isGraphMode()) return [];
  const inFlight = new Set(Object.values(status.activeAttempts || {}).map((entry) => entry.stepIndex));
  const blocked = new Set(Array.isArray(status.blockedSteps) ? status.blockedSteps : []);
  const skipped = new Set(Array.isArray(status.skippedSteps) ? status.skippedSteps : []);
  const ready = [];
  for (let i = 0; i < steps.length; i += 1) {
    if (blocked.has(i) || inFlight.has(i)) continue;
    if (skipIfMatches(steps[i].skipIf, taskDir)) {
      if (!skipped.has(i)) { recordSkippedStep(steps[i], i); skipped.add(i); }
      continue;
    }
    if (isStepSatisfied(i)) continue;
    const deps = Array.isArray(steps[i].dependsOn) ? steps[i].dependsOn : [];
    if (deps.every((dep) => { const j = resolveStepIndex(dep); return j >= 0 && isStepSatisfied(j); })) ready.push(i);
  }
  status.skippedSteps = [...skipped];
  return ready;
}
function handoffForWave(units, waveId) {
  const labels = units.map((unit) => `${steps[unit.stepIndex].id || `step-${unit.stepIndex}`}=${unit.agent}`);
  const attemptIds = Object.entries(status.activeAttempts || {})
    .filter(([, entry]) => units.some((unit) => unit.stepIndex === entry.stepIndex && unit.agent === entry.agent))
    .map(([attemptId, entry]) => `${entry.agent}=${attemptId}`);
  const outputIds = units.map((unit) => `${unit.agent}=${artifactOutputIdFor(steps[unit.stepIndex], unit.agent)}`);
  const inputIds = [...new Set(units.flatMap((unit) => (Array.isArray(steps[unit.stepIndex].artifactInputIds) ? steps[unit.stepIndex].artifactInputIds : [])))];
  return (
    `Invoke IN PARALLEL (one message, multiple Task calls): ${labels.join(' AND ')} for slug "${slug}"${waveId ? ` (waveId=${waveId})` : ''}. ` +
    `Each agent writes its artifact and owned receipt; the hook records slot joins from stops. Do not mutate status.json lifecycle fields. ` +
    `Artifact inputs: ${inputIds.length > 0 ? inputIds.join(', ') : 'manifest defaults'}; owned output IDs: ${outputIds.join('; ')}. ` +
    `Metrics attemptIds: ${attemptIds.join('; ')}. If the hook cannot identify a parallel stop, append a minimal { attemptId, outcome } receipt to .metrics-receipts.json; do not calculate duration. ${receiptPathClause()}` +
    decompositionReadyClause(units.map((unit) => steps[unit.stepIndex]))
  );
}
function blockedNotice(blockedIndex, agent) {
  const gated = [];
  for (let i = 0; i < steps.length; i += 1) {
    if (i === blockedIndex || isStepSatisfied(i)) continue;
    const deps = Array.isArray(steps[i].dependsOn) ? steps[i].dependsOn : [];
    if (deps.some((dep) => resolveStepIndex(dep) === blockedIndex)) gated.push(steps[i].id || `step-${i}`);
  }
  return `Step ${blockedIndex} (${agent}) is blocked for slug "${slug}"${gated.length > 0 ? ` and gates: ${gated.join(', ')}` : ''}. No independent ready step remains. Resume only via /task-continue ${slug}.`;
}
function noProgressNotice() {
  const pending = pendingStepIndexes().map((index) => steps[index].id || `step-${index}`);
  return `No schedulable step remains for slug "${slug}" (unsatisfied: ${pending.join(', ')}). Resume only via /task-continue ${slug}.`;
}
function deferReason(wave, deferred) {
  const sameAgent = deferred.some((index) => wave.some((chosen) => {
    const left = getStepAgents(steps[chosen]);
    return getStepAgents(steps[index]).some((agent) => left.includes(agent));
  }));
  if (sameAgent) return 'same agent already in the wave';
  const missingScope = [...wave, ...deferred].some((index) => declaredScopes(steps[index]).length === 0);
  if (missingScope) return 'writeScopes undeclared';
  return 'writeScopes overlap';
}
function dispatchReadyWave(prefixMessage) {
  const ready = computeReadySteps();
  if (ready.length === 0) return false;
  const { wave, deferred } = selectWave(ready);
  if (deferred.length > 0) {
    appendMetric({ type: 'parallel_conflict_deferred', at: now, stepIndex: wave[0], deferredStepIndexes: deferred, reason: deferReason(wave, deferred), source: 'hook', attributionConfidence: 'fallback' });
  }
  // Slot-filtered dispatch: only unsatisfied (stepIndex, agent) slots are invoked.
  const units = wave.flatMap((stepIndex) => unsatisfiedAgents(stepIndex).map((agent) => ({ stepIndex, agent })));
  if (units.length === 0) return false;
  const unitAgents = units.map((unit) => unit.agent);
  refuseImplementationStart(unitAgents, (agent) => implementationDebugRetry(agent));
  recordAllowedDebugRetries(unitAgents);
  const first = units[0].stepIndex;
  const waveId = `${status.metricsRunId || slug}:wave-${first}`;
  for (const unit of units) activateAttempts(steps[unit.stepIndex], unit.stepIndex, units.length > 1 ? waveId : null, [unit.agent]);
  writeStatus({
    pipelineIndex: first,
    currentAgent: units[0].agent,
    phase: 'executing',
    state: 'in_progress',
    awaitingHumanGate: false,
    parallelCompleted: [],
    parallelOutcomes: {},
    waveSteps: wave,
    waveId,
  });
  const stepIndexes = [...new Set(units.map((unit) => unit.stepIndex))];
  appendMetric({ type: 'parallel_wave_started', at: now, waveId, stepIndexes, agents: units.map((unit) => unit.agent), source: 'hook', attributionConfidence: 'high' });
  let message;
  if (units.length === 1) message = handoffForAgent(units[0].agent, steps[first]?.scope, steps[first]);
  else if (stepIndexes.length === 1 && steps[first].parallel && units.length === getStepAgents(steps[first]).length) message = handoffForParallelStep(steps[first]);
  else message = handoffForWave(units, waveId);
  out(prefixMessage ? `${prefixMessage} ${message}` : message);
  return true;
}
function resolveProducerStepIndex(agent, fromIndex) {
  const seen = new Set([fromIndex]);
  const stack = [fromIndex];
  let best = -1;
  while (stack.length > 0) {
    const node = stack.pop();
    const deps = Array.isArray(steps[node]?.dependsOn) ? steps[node].dependsOn : [];
    for (const dep of deps) {
      const j = resolveStepIndex(dep);
      if (j < 0 || seen.has(j)) continue;
      seen.add(j);
      if (getStepAgents(steps[j]).includes(agent)) best = Math.max(best, j);
      stack.push(j);
    }
  }
  return best >= 0 ? best : -1;
}
function repairUnattributableStop() {
  const entries = Object.entries(status.activeAttempts || {});
  if (entries.length === 0) return null;
  const bindByAgent = (agent) => {
    if (!agent) return null;
    const matches = entries.filter(([, entry]) => entry.agent === agent);
    return matches.length === 1 ? { attemptId: matches[0][0], entry: matches[0][1], confidence: 'fallback', repaired: true } : null;
  };
  const payloadAgent = typeof hookInput.agentType === 'string' ? hookInput.agentType : (typeof hookInput.agent_type === 'string' ? hookInput.agent_type : null);
  const byPayload = bindByAgent(payloadAgent);
  if (byPayload) return byPayload;
  if (Array.isArray(status.waveSteps) && status.waveSteps.length > 0) {
    const outcomes = status.parallelOutcomes || {};
    const unrecorded = status.waveSteps.flatMap((index) => getStepAgents(steps[index])).filter((agent) => !outcomes[agent]);
    if (unrecorded.length === 1) { const bySole = bindByAgent(unrecorded[0]); if (bySole) return bySole; }
  }
  const byCurrent = bindByAgent(status.currentAgent);
  if (byCurrent) return byCurrent;
  return null;
}
function repairHandoffMessage() {
  const listing = Object.entries(status.activeAttempts || {}).map(([attemptId, entry]) => `${entry.agent}=${attemptId}`).join('; ');
  return `Parallel stop could not be attributed for slug "${slug}": in-flight attempts ${listing}; no payload attemptId and no bound receipt for the finished agent. Resume deterministically: append a minimal { attemptId, outcome } receipt for the agent that just finished to .ai.local/team/tasks/${slug}/.metrics-receipts.json, then re-run the installed hooks/chain-team-phases.sh with that attemptId. Do not edit status.json manually.`;
}

const AGENT_HANDOFF = {
  'task-analyst': (s) =>
    `Invoke task-analyst for slug "${s}". Write brief.md and decomposition.md under .ai.local/team/tasks/${s}/. ` +
    `Upsert the analysis receipt in artifact-manifest.json; do not mutate status.json lifecycle fields. Do not use legacy phase analysis.`,
  debugger: (s) =>
    `Invoke debugger subagent for slug "${s}". Investigate root cause; write debug-report.md with fixApplied: true/false. ` +
    `Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'solution-architect': (s) =>
    `Invoke solution-architect for slug "${s}". Read brief.md; write architecture.md. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'migration-specialist': (s) =>
    `Invoke migration-specialist for slug "${s}". Read brief.md; write migration-plan.md. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'api-contract-reviewer': (s) =>
    `Invoke api-contract-reviewer (readonly) for slug "${s}". Write api-contract-review.md. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'ci-investigator': (s) =>
    `Invoke ci-investigator for slug "${s}". Diagnose CI failure; write ci-report.md; apply minimal fix. ` +
    `Use ci-investigation skill. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'feature-developer': (s) =>
    `Invoke feature-developer for slug "${s}". Read brief.md, decomposition.md, validation-report.md, review.md, architecture.md, migration-plan.md, api-contract-review.md, debug-report.md if present. ` +
    `Follow architecture/feature-delivery-workflow.md and architecture/reference-features.md. Include unit tests for mappers/logic before handoff. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'build-verifier': (s) =>
    `Invoke build-verifier (readonly) for slug "${s}". Run lint:js, lint:css, type-check, and targeted unit tests from app/. ` +
    `Write validation-report.md and emit receipt outcome completed or validation_failed. Do not edit production code.`,
  'accessibility-reviewer': (s) =>
    `Invoke accessibility-reviewer (readonly) for slug "${s}". Review UI diff; write a11y-review.md. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'performance-auditor': (s) =>
    `Invoke performance-auditor (readonly) for slug "${s}". Write perf-report.md. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'mockup-reviewer': (s) =>
    `Invoke mockup-reviewer (readonly) for slug "${s}". Write mockup-review.md. Load requestable mockup-review skill/rule. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'code-reviewer': (s) =>
    `Invoke code-reviewer subagent (readonly) for slug "${s}". Review git diff vs brief.md per tooling-and-review/code-review-mr.md. ` +
    `Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'security-reviewer': (s) =>
    `Invoke security-reviewer (readonly) for slug "${s}". Write security-review.md. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'qa-tester': (s, scope) =>
    `Invoke qa-tester for slug "${s}"${scope ? ` (scope: ${scope})` : ''}. ` +
    `Add/update tests per brief. Follow testing/playwright-agents.md. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'unit-test-planner': (s) =>
    `Invoke unit-test-planner for slug "${s}". Write unit-test-plan.md. Use unit-testing skill. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'unit-test-generator': (s) =>
    `Invoke unit-test-generator for slug "${s}". Implement specs from unit-test-plan.md. Use unit-testing skill. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'unit-test-healer': (s) =>
    `Invoke unit-test-healer for slug "${s}". Fix failing unit tests. Use unit-testing and debug-investigation skills. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'playwright-test-planner': (s) =>
    `Invoke playwright-test-planner for slug "${s}". Create/update app/__tests__/e2e/**/*.cases.md. ` +
    `Follow testing/playwright-agents.md and the playwright-e2e skill. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'playwright-test-generator': (s) =>
    `Invoke playwright-test-generator for slug "${s}". Generate/update *.spec.ts from matching *.cases.md. ` +
    `Use playwright MCP when available. Follow testing/playwright-agents.md and the playwright-e2e skill. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'playwright-test-healer': (s) =>
    `Invoke playwright-test-healer for slug "${s}". Fix failing/flaky e2e while preserving cases.md assertions. ` +
    `Use playwright MCP when available. Follow testing/playwright-agents.md and debug-investigation. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'tech-writer': (s) =>
    `Invoke tech-writer for slug "${s}". Write documentation.md from task artifacts. Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`,
  'openspec-author': (s, scope) =>
    `Invoke openspec-author for slug "${s}"${scope ? ` (scope: ${scope})` : ''}. ` +
    `Read openspec/config.yaml schema + rules; if openspec/** is absent, emit blocked ("openspec/** not initialized"). ` +
    `Author openspec/changes/<change-id>/{proposal.md, design.md, tasks.md, .openspec.yaml} and the capability spec delta per phase (explore|propose|apply|archive). ` +
    `Run \`openspec validate <change-id> --type change --strict\` and \`openspec validate --specs --strict\` (Phase 3); surface FAIL output verbatim. ` +
    `Upsert the owned terminal receipt (artifactOutputId \`openspec-change\`) in artifact-manifest.json with validator exit code + evidence paths; do not mutate status.json lifecycle fields. `,
};

const REVIEW_AGENTS = new Set([
  'code-reviewer',
  'accessibility-reviewer',
  'security-reviewer',
  'api-contract-reviewer',
]);

function metricsHandoff(agent) {
  const matches = Object.entries(status.activeAttempts || {}).filter(([, entry]) => entry.agent === agent);
  if (matches.length === 1) {
    return ` Metrics attemptId: ${matches[0][0]}; write owned artifact-manifest receipt outcome. If the hook cannot identify a parallel stop, append a minimal { attemptId, outcome } receipt to .metrics-receipts.json; do not mutate status.json or calculate duration.`;
  }
  return ' Metrics: use the supplied attemptId when available; for a parallel completion, write a minimal { attemptId, outcome } receipt to .metrics-receipts.json rather than relying on currentAgent. Do not calculate duration.';
}

function receiptPathClause() {
  return 'authoritativePaths are relative to the task folder (brief.md), not the repo root; put external files in evidencePaths.';
}
function artifactHandoff(step, agent) {
  const inputIds = Array.isArray(step?.artifactInputIds) ? step.artifactInputIds.join(', ') : 'manifest defaults';
  return ` Artifact inputs: ${inputIds}; owned output ID: ${artifactOutputIdFor(step, agent)}. Bind the terminal receipt to the supplied attemptId. ${receiptPathClause()}`;
}

// <<<implementation-rail>>>
// Opt-in. Omitted, "off", and non-production intents stay off. Only "on" applies.
function testBeforeHandoffRule() {
  return 'Include unit tests for mappers/logic before handoff.';
}
function railOnHandoffClause() {
  return ' Strict implementation rail: write a failing test before production edits; use a branch or worktree before the first implementation task; run code-reviewer between decomposition tasks; debug retries for this handoff are capped at two.';
}
function implementationRailApplies(pipeline) {
  if (!pipeline || typeof pipeline !== 'object') return false;
  const intent = typeof pipeline.intent === 'string' ? pipeline.intent : '';
  const level = pipeline.taskLevel;
  if (level === 'L0' || level === 0 || level === '0') return false;
  if (intent === 'docs-only' || intent === 'research' || intent === 'preset-only' || intent === 'spike') return false;
  if (pipeline.presetOnly === true) return false;
  return pipeline.implementationRail === 'on';
}
function briefHasOpenClarificationMarker(text) {
  if (typeof text !== 'string' || text.length === 0) return false;
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    let body = lines[index].trim().replace(/^(?:>\s*)+/, '');
    body = body.replace(/^(?:[-*+]|\d+[.)])\s+/, '');
    if (body.startsWith('[NEEDS CLARIFICATION]')) return true;
  }
  return false;
}
function implementationHandoffDecision(input) {
  const agent = input && input.agent;
  const applies = agent === 'feature-developer' && implementationRailApplies(input && input.pipeline);
  if (!applies) {
    return {
      start: true,
      rail: 'off',
      handoffRule: agent === 'feature-developer' ? testBeforeHandoffRule() : null,
      constraints: [],
    };
  }
  if (briefHasOpenClarificationMarker(input && input.briefText)) {
    return { start: false, rail: 'on', reason: 'open-marker', handoffRule: testBeforeHandoffRule(), constraints: [] };
  }
  const debugRetries = Number(input && input.debugRetryCount) || 0;
  if (input && input.debugRetry === true && debugRetries >= 2) {
    return { start: false, rail: 'on', reason: 'debug-retry-cap', handoffRule: testBeforeHandoffRule(), constraints: [] };
  }
  return {
    start: true,
    rail: 'on',
    handoffRule: testBeforeHandoffRule(),
    constraints: [
      'failing test before production edits',
      'branch or worktree before the first implementation task',
      'code-reviewer between decomposition tasks',
      'debug retries capped at two',
    ],
  };
}
// <<<implementation-rail-end>>>

function readPipelineRecord() {
  try {
    return JSON.parse(fs.readFileSync(pipelinePath, 'utf8'));
  } catch {
    return null;
  }
}
function readBriefText() {
  try {
    return fs.readFileSync(path.join(taskDir, 'brief.md'), 'utf8');
  } catch {
    return '';
  }
}
function countDebugImplementationRetries() {
  try {
    const metrics = JSON.parse(fs.readFileSync(METRICS_PATH, 'utf8'));
    const events = Array.isArray(metrics.events) ? metrics.events : [];
    return events.filter((event) => event && event.type === 'retry_scheduled' && event.nextAgent === 'feature-developer' && event.retryAfterFix === 'debugger').length;
  } catch {
    return 0;
  }
}
function featureDeveloperAlreadyStarted() {
  try {
    const metrics = JSON.parse(fs.readFileSync(METRICS_PATH, 'utf8'));
    const events = Array.isArray(metrics.events) ? metrics.events : [];
    return events.some((event) => event && event.type === 'attempt_started' && event.agent === 'feature-developer');
  } catch {
    return false;
  }
}
function implementationDebugRetry(agent) {
  return agent === 'feature-developer' && status.currentAgent === 'debugger' && featureDeveloperAlreadyStarted();
}
function blockImplementationStart(agent, debugRetry) {
  const decision = implementationHandoffDecision({
    agent,
    pipeline: readPipelineRecord(),
    briefText: readBriefText(),
    debugRetry: Boolean(debugRetry),
    debugRetryCount: countDebugImplementationRetries(),
  });
  if (decision.start) return null;
  if (decision.reason === 'debug-retry-cap') {
    return `Strict implementation rail is on for slug "${slug}". Debug retries for the implementation handoff are capped at two. Do not start implementation.`;
  }
  return `Strict implementation rail is on for slug "${slug}" and a [NEEDS CLARIFICATION] marker is open. Do not start implementation.`;
}
function refuseImplementationStart(agents, debugRetryFor) {
  const list = Array.isArray(agents) ? agents : [agents];
  for (let index = 0; index < list.length; index += 1) {
    const block = blockImplementationStart(list[index], debugRetryFor(list[index]));
    if (!block) continue;
    beginHumanGate();
    writeStatus({
      state: 'awaiting_approval',
      phase: 'human_gate',
      awaitingHumanGate: true,
      waveSteps: [],
      waveId: null,
      retryAfterFix: null,
      retryAfterFixStepIndex: null,
    });
    out(block);
    process.exit(0);
  }
}
function recordAllowedDebugRetries(agents) {
  if (!implementationRailApplies(readPipelineRecord())) return;
  const list = Array.isArray(agents) ? agents : [agents];
  for (let index = 0; index < list.length; index += 1) {
    if (!implementationDebugRetry(list[index])) continue;
    appendMetric({
      type: 'retry_scheduled',
      at: now,
      attemptId: null,
      nextAgent: 'feature-developer',
      retryAfterFix: 'debugger',
      source: 'hook',
      attributionConfidence: 'high',
    });
  }
}
function railInstructionClause(agent) {
  const decision = implementationHandoffDecision({
    agent,
    pipeline: readPipelineRecord(),
    briefText: readBriefText(),
    debugRetry: false,
    debugRetryCount: 0,
  });
  if (decision.rail !== 'on' || !decision.start) return '';
  return railOnHandoffClause();
}

function handoffForAgent(agent, scope, step = null) {
  const fn = AGENT_HANDOFF[agent];
  const handoff = fn ? fn(slug, scope) : `Invoke ${agent} subagent for slug "${slug}". Upsert the owned terminal receipt in artifact-manifest.json; do not mutate status.json lifecycle fields.`;
  return handoff + railInstructionClause(agent) + artifactHandoff(step, agent) + metricsHandoff(agent) + decompositionReadyClause(step ? [step] : []);
}

function handoffForParallelStep(step) {
  const agents = getStepAgents(step);
  const attemptIds = Object.entries(status.activeAttempts || {})
    .filter(([, entry]) => agents.includes(entry.agent))
    .map(([attemptId, entry]) => `${entry.agent}=${attemptId}`);
  return (
    `Invoke IN PARALLEL (one message, multiple Task calls): ${agents.join(' AND ')} for slug "${slug}". ` +
    `Each agent writes its artifact and owned receipt; the hook records parallelCompleted from stops. Do not mutate status.json lifecycle fields. ` +
    `Artifact inputs: ${Array.isArray(step.artifactInputIds) ? step.artifactInputIds.join(', ') : 'manifest defaults'}; owned output IDs: ${agents.map((agent) => `${agent}=${artifactOutputIdFor(step, agent)}`).join('; ')}. ` +
    `Metrics attemptIds: ${attemptIds.join('; ')}. If the hook cannot identify a parallel stop, append a minimal { attemptId, outcome } receipt to .metrics-receipts.json; do not calculate duration. ${receiptPathClause()}` +
    decompositionReadyClause([step])
  );
}

function hasGateAfter(agent, humanGates) {
  return Array.isArray(humanGates) && humanGates.includes(`after:${agent}`);
}

function hasGateAfterStep(step, humanGates) {
  if (!Array.isArray(humanGates) || !step) return false;
  if (typeof step.id === 'string' && step.id.length > 0 && humanGates.includes(`after:${step.id}`)) return true;
  return getStepAgents(step).some((a) => hasGateAfter(a, humanGates));
}

// A followup loop of the subagent that just finished arrives with no attemptId
// and no receipt for the attempt this same transition opened. That stop is not
// the next agent. A stop more than 15s later, still without a receipt, is a
// real missing receipt and must stall.
function isSchedulingEcho() {
  if (typeof hookInput.attemptId === 'string' && hookInput.attemptId.length > 0) return false;
  const entries = Object.entries(status.activeAttempts || {});
  if (entries.length !== 1) return false;
  const [attemptId, entry] = entries[0];
  const previous = status.lastCompletedAttempt;
  if (!previous || previous.completedAt !== entry.startedAt) return false;
  const ageMs = Date.parse(now) - Date.parse(entry.startedAt);
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > 15000) return false;
  const previousJoined = Object.values(status.joinedSlots || {}).some((slot) => slot && slot.attemptId === previous.attemptId);
  const linearAdvance = !isGraphMode() && typeof entry.stepIndex === 'number' && entry.stepIndex > 0;
  if (!previousJoined && !linearAdvance) return false;
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(taskDir, 'artifact-manifest.json'), 'utf8'));
    const artifacts = Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
    if (artifacts.some((item) => item && item.receipt && item.receipt.attemptId === attemptId)) return false;
  } catch {}
  return true;
}

function legacyFlow() {
  if (status.phase === 'analysis') {
    process.stdout.write('{}');
    process.exit(0);
  }
  if (status.phase === 'development' && (status.state === 'completed' || status.state === 'in_progress')) {
    writeStatus({ phase: 'executing', state: 'in_progress', currentAgent: 'build-verifier' });
    out(handoffForAgent('build-verifier'));
    process.exit(0);
  }
  if (status.currentAgent === 'build-verifier' && status.state === 'completed') {
    writeStatus({ phase: 'executing', state: 'in_progress', currentAgent: 'code-reviewer' });
    out(handoffForAgent('code-reviewer'));
    process.exit(0);
  }
  if (status.phase === 'review' && status.state === 'completed') {
    writeStatus({ phase: 'executing', state: 'in_progress', currentAgent: 'qa-tester' });
    out(handoffForAgent('qa-tester'));
    process.exit(0);
  }
  function scheduleLegacyRetry(agent, retryAfterFix) {
    const stepIndex = typeof status.pipelineIndex === 'number' ? status.pipelineIndex : 0;
    const predecessorAttemptId = status.lastCompletedAttempt?.attemptId || null;
    appendMetric({ type: 'retry_scheduled', at: now, attemptId: predecessorAttemptId, nextAgent: agent, retryAfterFix: retryAfterFix || null, source: 'hook', attributionConfidence: 'unknown' });
    activateAttempts({ agent }, stepIndex);
  }
  if (status.state === 'changes_requested') {
    const reviewer = status.currentAgent;
    if (!reviewer) {
      process.stdout.write('{}');
      process.exit(0);
    }
    scheduleLegacyRetry('feature-developer', reviewer);
    writeStatus({
      currentAgent: 'feature-developer',
      state: 'in_progress',
      phase: 'executing',
      retryAfterFix: reviewer,
    });
    out(handoffForAgent('feature-developer') + ` After fixes, re-run ${reviewer}.`);
    process.exit(0);
  }
  if (status.state === 'validation_failed' && status.currentAgent === 'build-verifier') {
    scheduleLegacyRetry('feature-developer', 'build-verifier');
    writeStatus({
      currentAgent: 'feature-developer',
      state: 'in_progress',
      phase: 'executing',
      retryAfterFix: 'build-verifier',
    });
    out(handoffForAgent('feature-developer') + ' Read validation-report.md. After fixes, re-run build-verifier.');
    process.exit(0);
  }
  if (status.state === 'completed' && status.retryAfterFix) {
    const retry = status.retryAfterFix;
    scheduleLegacyRetry(retry, null);
    writeStatus({ currentAgent: retry, state: 'in_progress', retryAfterFix: null });
    out(handoffForAgent(retry));
    process.exit(0);
  }
  if (status.phase === 'testing' && status.state === 'completed') {
    writeStatus({ phase: 'done', state: 'completed' });
    out(`Pipeline complete for "${slug}". Run /technical-retro ${slug}.`);
    process.exit(0);
  }
  process.stdout.write('{}');
  process.exit(0);
}


if (hookInput.action === 'end_human_gate') {
  // Only advance when a gate was actually open. A duplicate or retried
  // end_human_gate must be a no-op, not a silent pipeline skip.
  const gateWasOpen = Boolean(status.activeHumanGateEventId) || status.awaitingHumanGate === true;
  status.awaitingHumanGate = false;
  // A2 (retro §8): pin a single runId per pipeline so subsequent events don't
  // fragment the metrics ledger across multiple runId sequences. Prefer
  // metrics.json.task.runId when metrics already exist, then status.metricsRunId,
  // then mint a fresh seed only on first ever emit.
  try {
    if (fs.existsSync(METRICS_PATH)) {
      const existing = JSON.parse(fs.readFileSync(METRICS_PATH, 'utf8'));
      if (existing && existing.task && typeof existing.task.runId === 'string') {
        status.metricsRunId = existing.task.runId;
      }
    }
  } catch {}
  if (status.state === 'awaiting_approval') {
    status.state = 'in_progress';
    status.phase = status.phase === 'human_gate' ? 'executing' : status.phase;
  }
  if (status.activeHumanGateEventId) {
    appendMetric({
      type: 'human_gate_ended',
      at: now,
      gateStartedEventId: status.activeHumanGateEventId,
      source: 'orchestrator',
      attributionConfidence: 'high',
    });
    delete status.activeHumanGateEventId;
  }
  if (gateWasOpen && hookInput.activateNext && fs.existsSync(pipelinePath)) {
    let resumePipeline = null;
    try { resumePipeline = JSON.parse(fs.readFileSync(pipelinePath, 'utf8')); } catch {}
    if (resumePipeline) {
      const resumeSteps = resumePipeline.steps || [];
      if (resumeSteps.some((step) => step && Array.isArray(step.dependsOn))) {
        steps = resumeSteps;
        status.blockedSteps = [];
        status.parallelCompleted = [];
        status.parallelOutcomes = {};
        status.waveSteps = [];
        status.waveId = null;
        if (dispatchReadyWave()) process.exit(0);
        if (pendingStepIndexes().length === 0) {
          status.state = 'completed';
          completePipeline({ pipelineIndex: resumeSteps.length, phase: 'done', state: 'completed', currentAgent: null, awaitingHumanGate: false });
        }
        out(noProgressNotice());
        process.exit(0);
      }
      const resumeStart = (typeof status.pipelineIndex === 'number' ? status.pipelineIndex : 0) + 1;
      const resumeNext = findNextExecutableStep(resumeSteps, resumeStart, taskDir);
      if (resumeNext) {
        const resumeAgents = getStepAgents(resumeNext.step);
        refuseImplementationStart(resumeAgents, (agent) => implementationDebugRetry(agent));
        recordAllowedDebugRetries(resumeAgents);
        activateAttempts(resumeNext.step, resumeNext.index);
        writeStatus({
          pipelineIndex: resumeNext.index,
          currentAgent: resumeAgents[0],
          phase: 'executing',
          state: 'in_progress',
          awaitingHumanGate: false,
          parallelCompleted: [],
        });
        if (resumeNext.step.parallel && resumeAgents.length > 1) out(handoffForParallelStep(resumeNext.step));
        else out(handoffForAgent(resumeAgents[0], resumeNext.step.scope, resumeNext.step));
        process.exit(0);
      }
      // Gate on the final step: no executable step remains. Complete the
      // pipeline instead of leaving it in_progress forever.
      status.state = 'completed';
      completePipeline({
        pipelineIndex: resumeSteps.length,
        phase: 'done',
        state: 'completed',
        currentAgent: null,
        awaitingHumanGate: false,
      });
    }
  }
  // A2 (retro §8): if gate closes the final human gate of the pipeline
  // (no resume happens, or current step's gate was the last), surface
  // state="awaiting_approval" so a subsequent /task-continue doesn't misinterpret
  // the post-gate idle state as "still in progress".
  {
    let gateWasTerminal = false;
    if (!hookInput.activateNext && fs.existsSync(pipelinePath)) {
      try {
        const pipe = JSON.parse(fs.readFileSync(pipelinePath, 'utf8'));
        const steps = pipe.steps || [];
        const idx = typeof status.pipelineIndex === 'number' ? status.pipelineIndex : 0;
        const cur = steps[idx];
        const gates = Array.isArray(pipe.humanGates) ? pipe.humanGates : [];
        const hasGate = (step) => Array.isArray(gates) && gates.some((g) => typeof g === 'string' && getStepAgents(step).some((a) => g === `after:${a}`));
        if (cur && hasGate(cur)) gateWasTerminal = true;
      } catch {}
    }
    writeStatus({
      awaitingHumanGate: false,
      state: gateWasTerminal ? 'awaiting_approval' : status.state,
      phase: status.phase,
    });
  }
  process.stdout.write(JSON.stringify({ ok: true, action: 'end_human_gate', activeHumanGateEventId: status.activeHumanGateEventId || null }));
  process.exit(0);
}

if (!fs.existsSync(pipelinePath)) {
  legacyFlow();
}

let pipeline;
let pipelineParseError = null;
try {
  pipeline = JSON.parse(fs.readFileSync(pipelinePath, 'utf8'));
} catch (error) {
  pipelineParseError = error;
}
// Modern pipelines carry an `intent` field. If pipeline.json is present but
// unparseable, surface the error so the orchestrator can stop and report
// instead of falling back to legacyFlow() — which silently drops modern
// roles like `openspec-author`, `qa-tester`, and the test-planner trio.
if (pipelineParseError) {
  if (fs.existsSync(pipelinePath)) {
    const raw = fs.readFileSync(pipelinePath, 'utf8');
    const hasModernIntent = /"intent"\s*:/.test(raw);
    appendMetric({
      eventId: `${status.metricsRunId || slug}:pipeline_parse_error:${Date.now()}`,
      type: 'pipeline_parse_error',
      at: now,
      source: 'hook',
      attributionConfidence: 'high',
      error: String(pipelineParseError.message || pipelineParseError),
      hasModernIntent,
    });
    if (hasModernIntent) {
      writeStatus({ state: 'blocked', phase: 'blocked', currentAgent: 'task-router' });
      process.stdout.write(JSON.stringify({
        followup_message: `pipeline.json is malformed for slug "${slug}" — JSON parse error: ${pipelineParseError.message}. Re-run the task-router to regenerate pipeline.json, then resume via /task-continue ${slug}.`,
      }));
      process.exit(0);
    }
  }
  legacyFlow();
}

steps = pipeline.steps || [];
if (isSchedulingEcho()) {
  process.stdout.write('{}');
  process.exit(0);
}
const initialIdx = typeof status.pipelineIndex === 'number' ? status.pipelineIndex : 0;
const initialStep = steps[initialIdx];
const activeAttemptCountBeforeFinish = Object.keys(status.activeAttempts || {}).length;
const completingAgentHint = (() => {
  const resolved = resolvedAttempt();
  if (resolved?.entry?.agent) return resolved.entry.agent;
  if (status.currentAgent) return status.currentAgent;
  return getStepAgents(initialStep)[0];
})();
const reconcilingAttempt = resolvedAttempt();
const wasWaitingForReceipt = status.state === 'awaiting_artifact_receipt';
reconcileStatusFromManifest(completingAgentHint, initialStep, reconcilingAttempt);
if (status.state === 'awaiting_artifact_receipt') {
  writeStatus({});
  emitArtifactStall(artifactStallMessage, !wasWaitingForReceipt);
  process.exit(0);
}
let finishedAttempt = finishActiveAttempt();
if (!finishedAttempt && activeAttemptCountBeforeFinish > 0) {
  if (!hookInput.attemptId) {
    const repaired = repairUnattributableStop();
    if (repaired) {
      appendMetric({ type: 'parallel_attribution_repair', at: now, attemptIds: [repaired.attemptId], source: 'hook', attributionConfidence: 'fallback' });
      reconcileStatusFromManifest(repaired.entry.agent, steps[repaired.entry.stepIndex], repaired);
      if (status.state === 'awaiting_artifact_receipt') {
        writeStatus({});
        emitArtifactStall(artifactStallMessage, true);
        process.exit(0);
      }
      finishedAttempt = finishActiveAttempt(repaired);
    } else {
      writeStatus({});
      out(repairHandoffMessage());
      process.exit(0);
    }
  } else {
    process.stdout.write('{}');
    process.exit(0);
  }
}
endHumanGateIfResumed();
if (steps.length === 0 || pipeline.autoChain === false) {
  writeStatus({});
  process.stdout.write('{}');
  process.exit(0);
}

if (status.awaitingHumanGate || status.state === 'awaiting_approval') {
  process.stdout.write('{}');
  process.exit(0);
}

function nearestPrecedingStepIndex(agent, fromIndex, fallback) {
  for (let index = fromIndex - 1; index >= 0; index -= 1) {
    if (getStepAgents(steps[index]).includes(agent)) return index;
  }
  const match = steps.findIndex((step) => getStepAgents(step).includes(agent));
  return match >= 0 ? match : fallback;
}
function scheduleRetry(agent, retryAfterFix, predecessor, explicitStepIndex = null) {
  if (agent === 'feature-developer') {
    refuseImplementationStart([agent], () => retryAfterFix === 'debugger');
  }
  const currentIndex = typeof status.pipelineIndex === 'number' ? status.pipelineIndex : 0;
  const explicitOk = Number.isInteger(explicitStepIndex) && getStepAgents(steps[explicitStepIndex]).includes(agent);
  const stepIndex = explicitOk ? explicitStepIndex : nearestPrecedingStepIndex(agent, currentIndex, -1);
  // Refuse to activate an agent the pipeline never planned; callers fall back to a human gate.
  if (stepIndex < 0) return -1;
  const predecessorAttemptId = predecessor?.attemptId || status.lastCompletedAttempt?.attemptId || null;
  appendMetric({ type: 'retry_scheduled', at: now, attemptId: predecessorAttemptId, nextAgent: agent, retryAfterFix: retryAfterFix || null, source: 'hook', attributionConfidence: predecessor ? predecessor.confidence : 'unknown' });
  activateAttempts(steps[stepIndex] || { agent }, stepIndex);
  return stepIndex;
}

const idx = typeof status.pipelineIndex === 'number' ? status.pipelineIndex : 0;
const currentStep = steps[idx];
const completedAgent = finishedAttempt?.entry?.agent || status.currentAgent || getStepAgents(currentStep)[0];
const completedStepIndex = Number.isInteger(finishedAttempt?.entry?.stepIndex) ? finishedAttempt.entry.stepIndex : idx;
const stepAgents = getStepAgents(currentStep);
const activeWave = isGraphMode() && Array.isArray(status.waveSteps) && status.waveSteps.filter((i) => Number.isInteger(i) && steps[i]).length > 0
  ? status.waveSteps.filter((i) => Number.isInteger(i) && steps[i])
  : null;
const waveIndexes = activeWave
  ? activeWave
  : (currentStep?.parallel && stepAgents.length > 1
    ? [idx]
    : (isGraphMode() && finishedAttempt ? [completedStepIndex] : null));


if (waveIndexes) {
  const waveAgents = waveIndexes.flatMap((i) => getStepAgents(steps[i]));
  const done = [...(status.parallelCompleted || [])];
  if (isGraphMode()) {
    for (const waveStep of waveIndexes) {
      for (const waveAgent of getStepAgents(steps[waveStep])) {
        if (isSlotSatisfied(waveStep, waveAgent) && !done.includes(waveAgent)) done.push(waveAgent);
      }
    }
  }
  const outcomes = { ...(status.parallelOutcomes || {}) };
  if (finishedAttempt && completedAgent) {
    if (!done.includes(completedAgent)) done.push(completedAgent);
    outcomes[completedAgent] = {
      outcome: finishedAttempt.outcome || status.state,
      attemptId: finishedAttempt.attemptId,
      confidence: finishedAttempt.confidence,
    };
  }
  if (finishedAttempt && completedAgent && isGraphMode() && (finishedAttempt.outcome || status.state) === 'completed') {
    const completedSlots = readJoinedSlots();
    completedSlots[graphSlotKey(completedStepIndex, completedAgent)] = {
      agent: completedAgent,
      stepIndex: completedStepIndex,
      attemptId: finishedAttempt.attemptId,
      outcome: 'completed',
    };
    status.joinedSlots = completedSlots;
    appendMetric({ type: 'step_joined', at: now, stepIndex: completedStepIndex, slotKeys: [graphSlotKey(completedStepIndex, completedAgent)], attemptIds: [finishedAttempt.attemptId], source: 'hook', attributionConfidence: 'high' });
  }
  writeStatus({ parallelCompleted: done, parallelOutcomes: outcomes });
  const remaining = waveAgents.filter((agent) => !done.includes(agent));
  if (remaining.length > 0) {
    process.stdout.write('{}');
    process.exit(0);
  }

  const blockedProducer = waveAgents.find((agent) => outcomes[agent]?.outcome === 'blocked');
  if (blockedProducer) {
    if (isGraphMode()) {
      const blockedStepIndex = waveIndexes.find((i) => getStepAgents(steps[i]).includes(blockedProducer));
      status.blockedSteps = [...new Set([...(status.blockedSteps || []), blockedStepIndex])];
      writeStatus({ state: 'blocked', phase: 'blocked', currentAgent: blockedProducer, parallelCompleted: [], parallelOutcomes: {}, waveSteps: [], waveId: null });
      if (!dispatchReadyWave(`Step ${blockedStepIndex} (${blockedProducer}) is blocked; proceeding with independent ready steps.`)) out(blockedNotice(blockedStepIndex, blockedProducer));
      process.exit(0);
    }
    writeStatus({ parallelCompleted: [], parallelOutcomes: {}, state: 'blocked', phase: 'blocked', currentAgent: blockedProducer });
    process.stdout.write('{}');
    process.exit(0);
  }

  const retryReviewer = waveAgents.find((agent) => outcomes[agent]?.outcome === 'changes_requested');
  if (retryReviewer === 'mockup-reviewer') {
    beginHumanGate();
    writeStatus({
      awaitingHumanGate: true,
      state: 'awaiting_approval',
      currentAgent: 'mockup-reviewer',
      parallelCompleted: [],
      parallelOutcomes: {},
      waveSteps: [],
      waveId: null,
    });
    out(`Mockup review FAIL for slug "${slug}". Read mockup-review.md. Resume only via /task-continue. Do not retry feature-developer.`);
    process.exit(0);
  }
  if (retryReviewer) {
    if (isGraphMode()) {
      const reviewerStepIndex = waveIndexes.find((i) => getStepAgents(steps[i]).includes(retryReviewer));
      const producerIndex = resolveProducerStepIndex('feature-developer', reviewerStepIndex);
      if (producerIndex < 0) {
        beginHumanGate();
        writeStatus({ awaitingHumanGate: true, state: 'awaiting_approval', currentAgent: retryReviewer, parallelCompleted: [], parallelOutcomes: {}, waveSteps: [], waveId: null });
        out(`${retryReviewer} requested changes for slug "${slug}" but no graph ancestor authors fixes. Read the review artifact. Resume only via /task-continue.`);
        process.exit(0);
      }
      const graphPredecessor = outcomes[retryReviewer]
        ? { attemptId: outcomes[retryReviewer].attemptId, confidence: outcomes[retryReviewer].confidence }
        : finishedAttempt;
      appendMetric({ type: 'retry_scheduled', at: now, attemptId: graphPredecessor?.attemptId || status.lastCompletedAttempt?.attemptId || null, nextAgent: 'feature-developer', retryAfterFix: retryReviewer, source: 'hook', attributionConfidence: graphPredecessor ? graphPredecessor.confidence : 'unknown' });
      invalidateFrom(producerIndex, reviewerStepIndex);
      const siblingOutcomes = { ...(status.parallelOutcomes || {}) };
      delete siblingOutcomes[retryReviewer];
      status.parallelOutcomes = siblingOutcomes;
      writeStatus({ state: 'in_progress', phase: 'executing', waveSteps: [], waveId: null, retryAfterFix: null, retryAfterFixStepIndex: null });
      if (!dispatchReadyWave(`Step ${reviewerStepIndex} (${retryReviewer}) requested changes; re-dispatching unsatisfied steps.`)) out(noProgressNotice());
      process.exit(0);
    }
    const retryAfterFixStepIndex = idx;
    const predecessor = outcomes[retryReviewer]
      ? {
          attemptId: outcomes[retryReviewer].attemptId,
          confidence: outcomes[retryReviewer].confidence,
        }
      : finishedAttempt;
    const developerIndex = scheduleRetry('feature-developer', retryReviewer, predecessor);
    if (developerIndex < 0) {
      beginHumanGate();
      writeStatus({
        awaitingHumanGate: true,
        state: 'awaiting_approval',
        currentAgent: retryReviewer,
        parallelCompleted: [],
        parallelOutcomes: {},
      });
      out(`${retryReviewer} requested changes for slug "${slug}" but this pipeline has no feature-developer step. Read the review artifact. Resume only via /task-continue.`);
      process.exit(0);
    }
    writeStatus({
      pipelineIndex: developerIndex,
      currentAgent: 'feature-developer',
      state: 'in_progress',
      phase: 'executing',
      retryAfterFix: retryReviewer,
      retryAfterFixStepIndex,
      parallelCompleted: [],
      parallelOutcomes: {},
    });
    out(handoffForAgent('feature-developer', steps[developerIndex]?.scope, steps[developerIndex]) + ` After fixes, re-run ${retryReviewer}.`);
    process.exit(0);
  }

    if (isGraphMode()) {
    const validationProducer = waveAgents.find((agent) => outcomes[agent]?.outcome === 'validation_failed');
    if (validationProducer) {
      const verifierStepIndex = waveIndexes.find((i) => getStepAgents(steps[i]).includes(validationProducer));
      const producerIndex = resolveProducerStepIndex('feature-developer', verifierStepIndex);
      if (producerIndex >= 0) {
        appendMetric({ type: 'retry_scheduled', at: now, attemptId: outcomes[validationProducer]?.attemptId || null, nextAgent: 'feature-developer', retryAfterFix: validationProducer, source: 'hook', attributionConfidence: 'fallback' });
        invalidateFrom(producerIndex, verifierStepIndex);
        writeStatus({ state: 'in_progress', phase: 'executing', parallelCompleted: [], parallelOutcomes: {}, waveSteps: [], waveId: null });
        if (dispatchReadyWave(`Step ${verifierStepIndex} (${validationProducer}) failed validation; re-dispatching unsatisfied steps.`)) process.exit(0);
      }
    }
    const gatedStep = waveIndexes.find((i) => hasGateAfterStep(steps[i], pipeline.humanGates));
    if (gatedStep !== undefined) {
      beginHumanGate();
      writeStatus({ awaitingHumanGate: true, state: 'awaiting_approval', currentAgent: completedAgent, pipelineIndex: gatedStep, parallelCompleted: [], parallelOutcomes: {}, waveSteps: [], waveId: null });
      process.stdout.write('{}');
      process.exit(0);
    }
    writeStatus({ parallelCompleted: [], parallelOutcomes: {}, waveSteps: [], waveId: null, state: 'completed' });
    if (dispatchReadyWave()) process.exit(0);
    if (Object.keys(status.activeAttempts || {}).length > 0) {
      process.stdout.write('{}');
      process.exit(0);
    }
    if (pendingStepIndexes().length === 0) {
      completePipeline({ pipelineIndex: steps.length, phase: 'done', state: 'completed', currentAgent: null, awaitingHumanGate: false });
    }
    out(noProgressNotice());
    process.exit(0);
  }

  writeStatus({ parallelCompleted: [], parallelOutcomes: {}, state: 'completed' });
}

if (status.state === 'blocked') {
  if (isGraphMode()) {
    status.blockedSteps = [...new Set([...(status.blockedSteps || []), idx])];
    writeStatus({ state: 'blocked', phase: 'blocked', currentAgent: completedAgent, waveSteps: [], waveId: null, parallelCompleted: [], parallelOutcomes: {} });
    if (!dispatchReadyWave(`Step ${idx} (${completedAgent}) is blocked; proceeding with independent ready steps.`)) out(blockedNotice(idx, completedAgent));
    process.exit(0);
  }
  writeStatus({ state: 'blocked', phase: 'blocked', currentAgent: completedAgent });
  process.stdout.write('{}');
  process.exit(0);
}

if (status.state === 'changes_requested' && (completedAgent === 'mockup-reviewer' || status.currentAgent === 'mockup-reviewer')) {
  beginHumanGate();
  writeStatus({
    awaitingHumanGate: true,
    state: 'awaiting_approval',
    currentAgent: 'mockup-reviewer',
  });
  out(`Mockup review FAIL for slug "${slug}". Read mockup-review.md. Resume only via /task-continue. Do not retry feature-developer.`);
  process.exit(0);
}

if (status.state === 'changes_requested') {
  const reviewer = status.currentAgent || finishedAttempt?.entry?.agent;
  if (!reviewer) {
    process.stdout.write('{}');
    process.exit(0);
  }
  const retryAfterFixStepIndex = typeof status.pipelineIndex === 'number' ? status.pipelineIndex : 0;
  const developerIndex = scheduleRetry('feature-developer', reviewer, finishedAttempt);
  if (developerIndex < 0) {
    beginHumanGate();
    writeStatus({ awaitingHumanGate: true, state: 'awaiting_approval', currentAgent: reviewer });
    out(`${reviewer} requested changes for slug "${slug}" but this pipeline has no feature-developer step. Read the review artifact. Resume only via /task-continue.`);
    process.exit(0);
  }
  writeStatus({
    pipelineIndex: developerIndex,
    currentAgent: 'feature-developer',
    state: 'in_progress',
    phase: 'executing',
    retryAfterFix: reviewer,
    retryAfterFixStepIndex,
  });
  out(handoffForAgent('feature-developer', steps[developerIndex]?.scope, steps[developerIndex]) + ` After fixes, re-run ${reviewer}.`);
  process.exit(0);
}

if (status.state === 'validation_failed' && status.currentAgent === 'build-verifier') {
  const retryAfterFixStepIndex = typeof status.pipelineIndex === 'number' ? status.pipelineIndex : 0;
  const developerIndex = scheduleRetry('feature-developer', 'build-verifier', finishedAttempt);
  if (developerIndex < 0) {
    beginHumanGate();
    writeStatus({ awaitingHumanGate: true, state: 'awaiting_approval', currentAgent: 'build-verifier' });
    out(`Validation failed for slug "${slug}" but this pipeline has no feature-developer step. Read validation-report.md. Resume only via /task-continue.`);
    process.exit(0);
  }
  writeStatus({
    pipelineIndex: developerIndex,
    currentAgent: 'feature-developer',
    state: 'in_progress',
    phase: 'executing',
    retryAfterFix: 'build-verifier',
    retryAfterFixStepIndex,
  });
  out(handoffForAgent('feature-developer', steps[developerIndex]?.scope, steps[developerIndex]) + ' Read validation-report.md. After fixes, re-run build-verifier.');
  process.exit(0);
}

if (status.state === 'completed' && status.retryAfterFix) {
  const retry = status.retryAfterFix;
  const retryIndex = scheduleRetry(retry, null, finishedAttempt, status.retryAfterFixStepIndex);
  if (retryIndex >= 0) {
    writeStatus({ pipelineIndex: retryIndex, currentAgent: retry, state: 'in_progress', retryAfterFix: null, retryAfterFixStepIndex: null });
    out(handoffForAgent(retry, steps[retryIndex]?.scope, steps[retryIndex]));
    process.exit(0);
  }
  // The reviewer to re-run is no longer in steps[]; drop the marker and advance normally.
  writeStatus({ retryAfterFix: null, retryAfterFixStepIndex: null });
}

if (!currentStep) {
  completePipeline({ phase: 'done', state: 'completed', currentAgent: null });
}

if (hasGateAfterStep(currentStep, pipeline.humanGates)) {
  beginHumanGate();
  writeStatus({
    awaitingHumanGate: true,
    state: 'awaiting_approval',
    currentAgent: completedAgent,
  });
  process.stdout.write('{}');
  process.exit(0);
}

if (isGraphMode()) {
  if (Object.keys(status.activeAttempts || {}).length > 0) {
    process.stdout.write('{}');
    process.exit(0);
  }
  if (dispatchReadyWave()) process.exit(0);
  if (pendingStepIndexes().length === 0) {
    completePipeline({ pipelineIndex: steps.length, phase: 'done', state: 'completed', currentAgent: null, awaitingHumanGate: false });
  }
  out(noProgressNotice());
  process.exit(0);
}

const next = findNextExecutableStep(steps, idx + 1, taskDir);
if (!next) {
  completePipeline({
    pipelineIndex: steps.length,
    phase: 'done',
    state: 'completed',
    currentAgent: null,
    awaitingHumanGate: false,
  });
}

const { step: nextStep, index: nextIdx } = next;
const nextAgents = getStepAgents(nextStep);

refuseImplementationStart(nextAgents, (agent) => implementationDebugRetry(agent));
recordAllowedDebugRetries(nextAgents);
activateAttempts(nextStep, nextIdx);
writeStatus({
  pipelineIndex: nextIdx,
  currentAgent: nextAgents[0],
  phase: 'executing',
  state: 'in_progress',
  awaitingHumanGate: false,
  parallelCompleted: [],
});

if (nextStep.parallel && nextAgents.length > 1) {
  out(handoffForParallelStep(nextStep));
} else {
  out(handoffForAgent(nextAgents[0], nextStep.scope, nextStep));
}
NODE

# --- In-task self-learning postflight ----------------------------------------
# One loop run per completed stop, as a second process: capture must not depend
# on an agent remembering to run it. The child's stdout is forwarded to stderr
# so the hook's own stdout contract (the JSON above) is untouched; `|| true`
# plus an unconditional exit 0 keep a loop failure from failing the task; and
# `--strict` is never passed — a gate must not live in a hook.
INPUT="$input" node <<'POSTFLIGHT' || true
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

// <<<standards-draft>>>
// Explicit payload only. This postflight never walks the repo and never
// creates `.ai.local/rules/`. The same provenance tag does not rewrite an
// accepted Gotchas, Patterns, or Decisions line.
function standardsDraftTag(provenance) {
  return '(`' + provenance + '`)';
}

function standardsDraftLineIndex(content, header) {
  if (content.startsWith(header) && (content.length === header.length || content.charAt(header.length) === '\n')) return 0;
  const at = content.indexOf('\n' + header + '\n');
  if (at !== -1) return at + 1;
  if (content.endsWith('\n' + header)) return content.length - header.length;
  return -1;
}

function standardsDraftSection(content, name) {
  const header = '## ' + name;
  const start = standardsDraftLineIndex(content, header);
  if (start === -1) return null;
  const from = start + header.length;
  const next = content.indexOf('\n## ', from);
  const end = next === -1 ? content.length : next;
  return content.slice(start, end);
}

function standardsDraftProtected(content) {
  const names = ['Language', 'Gotchas', 'Patterns', 'Decisions', 'Advisory index'];
  let snapshot = '';
  for (let index = 0; index < names.length; index += 1) {
    const body = standardsDraftSection(content, names[index]);
    snapshot += names[index] + '\n' + (body === null ? '' : body) + '\n';
  }
  return snapshot;
}

function standardsDraftNormalize(line) {
  return line.trim().replace(/\s+/g, ' ').replace(/^-\s+/, '').replace(/\s+\(`[^`]*`\)$/, '').toLowerCase();
}

function standardsDraftAccepted(content, text) {
  const pending = standardsDraftSection(content, 'Pending');
  let rest = content;
  if (pending !== null) {
    const start = content.indexOf(pending);
    rest = content.slice(0, start) + content.slice(start + pending.length);
  }
  const needle = standardsDraftNormalize(text);
  if (!needle) return false;
  const lines = rest.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!/^-\s+\S/.test(line)) continue;
    if (standardsDraftNormalize(line) === needle) return true;
  }
  return false;
}

function standardsDraftAppendPending(content, line) {
  const header = '## Pending';
  const start = standardsDraftLineIndex(content, header);
  if (start === -1) {
    const sep = content.endsWith('\n') ? '\n' : '\n\n';
    return content + sep + header + '\n\n' + line + '\n';
  }
  const from = start + header.length;
  const next = content.indexOf('\n## ', from);
  const end = next === -1 ? content.length : next;
  let body = content.slice(from, end);
  const hasBullet = /(^|\n)-\s+\S/.test(body);
  if (!hasBullet && /(^|\n)-[ \t]*(?=\n|$)/.test(body)) {
    body = body.replace(/(^|\n)-[ \t]*(?=\n|$)/, '$1' + line);
  } else if (body.endsWith('\n\n')) {
    body = body.slice(0, -1) + line + '\n\n';
  } else if (body.endsWith('\n')) {
    body = body + line + '\n';
  } else {
    body = body + '\n' + line + '\n';
  }
  return content.slice(0, from) + body + content.slice(end);
}

function standardsDraftProvenance(draft) {
  if (!draft || typeof draft.provenance !== 'string') return '';
  const provenance = draft.provenance.trim();
  if (/^incident: [A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/.test(provenance)) return provenance;
  const read = /^read: ([A-Za-z0-9][A-Za-z0-9._/-]{0,160})$/.exec(provenance);
  if (!read) return '';
  const parts = read[1].split('/');
  if (parts.indexOf('..') !== -1 || parts.indexOf('.') !== -1) return '';
  if (read[1] === '.ai.local/rules' || read[1].indexOf('.ai.local/rules/') === 0) return '';
  return provenance;
}

function standardsDraftWrite(target, content) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temporary = target + '.' + String(process.pid) + '.tmp';
  fs.writeFileSync(temporary, content);
  fs.renameSync(temporary, target);
}

function appendOptionalStandardsDraft(root, draft) {
  const provenance = standardsDraftProvenance(draft);
  if (!provenance) return { wrote: false, reason: 'provenance' };
  const text = draft && typeof draft.text === 'string' ? draft.text.trim() : '';
  if (!text || text.length > 400 || text.indexOf('\n') !== -1 || text.indexOf('\r') !== -1 || text.indexOf('## ') !== -1) {
    return { wrote: false, reason: 'text' };
  }
  let destination = 'conventions';
  if (draft.destination != null) {
    if (draft.destination === 'conventions' || draft.destination === 'rules-library') destination = draft.destination;
    else return { wrote: false, reason: 'destination' };
  }
  const line = '- ' + text + ' ' + standardsDraftTag(provenance);
  const overlay = path.join(root, '.ai.local');
  const rulesDir = path.join(overlay, 'rules');
  const rulesPrefix = rulesDir + path.sep;

  if (destination === 'rules-library') {
    const stem = draft && typeof draft.stem === 'string' ? draft.stem : '';
    if (!/^[a-z0-9]+(?:-[a-z0-9]+){0,8}$/.test(stem) || stem.length > 48) {
      return { wrote: false, reason: 'stem' };
    }
    const libraryDir = path.join(overlay, 'rules-library');
    const target = path.join(libraryDir, stem + '.md');
    const libraryPrefix = libraryDir + path.sep;
    if (!target.startsWith(libraryPrefix)) return { wrote: false, reason: 'path' };
    if (target === rulesDir || target.startsWith(rulesPrefix)) return { wrote: false, reason: 'rules' };
    let existing = null;
    try {
      existing = fs.readFileSync(target, 'utf8');
    } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error;
    }
    if (existing !== null) {
      if (existing.indexOf(standardsDraftTag(provenance)) !== -1) {
        return { wrote: false, reason: 'same-provenance', target: target };
      }
      const prefix = existing.endsWith('\n') ? '' : '\n';
      fs.appendFileSync(target, prefix + line + '\n');
      return { wrote: true, target: target, mode: 'append-provenance' };
    }
    standardsDraftWrite(target, '# ' + stem + '\n\nPending draft. Inactive until a human moves this file into `.ai.local/rules/`.\n\n' + line + '\n');
    return { wrote: true, target: target, mode: 'create' };
  }

  const conventionsPath = path.join(overlay, 'conventions.md');
  if (conventionsPath === rulesDir || conventionsPath.startsWith(rulesPrefix)) {
    return { wrote: false, reason: 'rules' };
  }
  let content = null;
  try {
    content = fs.readFileSync(conventionsPath, 'utf8');
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
  }
  if (content === null) content = '# Living conventions\n';
  if (content.indexOf(standardsDraftTag(provenance)) !== -1) {
    return { wrote: false, reason: 'same-provenance', target: conventionsPath };
  }
  const before = standardsDraftProtected(content);
  const next = standardsDraftAppendPending(content, line);
  if (standardsDraftProtected(next) !== before) {
    return { wrote: false, reason: 'protected', target: conventionsPath };
  }
  standardsDraftWrite(conventionsPath, next);
  return {
    wrote: true,
    target: conventionsPath,
    mode: standardsDraftAccepted(content, text) ? 'provenance-only' : 'pending',
  };
}
// <<<standards-draft-end>>>

let input;
try {
  input = JSON.parse(process.env.INPUT || '');
} catch {
  process.exit(0);
}
if (!input || input.status !== 'completed') {
  process.exit(0);
}

// --- TEAM_DB_PROJECTION -------------------------------------------------------
// The status, metrics, compaction and focus writes are already durable when this
// postflight starts. The projection is a bounded child process: it must never
// fail this stop, never change hook stdout/stderr beyond the capability line,
// and never write a task file. A disabled switch, a missing script, or a
// runtime without `node:sqlite` is a skip; a child failure is one log line.
// This is a plain region marker, not a `hook-slot`: the block is identical in
// all 40 rendered bodies and needs no per-stack fragment.
// <<<team-db-projection>>>
function teamDbTruthy(value) {
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

function teamDbLogPath(env) {
  const override = typeof env.AI_RULES_TEAM_DB_LOG === 'string' ? env.AI_RULES_TEAM_DB_LOG.trim() : '';
  if (override) return path.resolve(override);
  return path.join(process.cwd(), '.ai.local', 'team', 'team-db-errors.log');
}

function teamDbLogPhase(env) {
  const value = typeof env.AI_RULES_TEAM_DB_SEAM === 'string' ? env.AI_RULES_TEAM_DB_SEAM.trim() : '';
  return value === 'hook' || value === 'receipt' || value === 'cli' || value === 'serve' ? value : 'hook';
}

// One line per failure, newest 200 lines and at most 64 KiB. Never a prompt
// body: only the code and the message this block owns.
function teamDbLogFailure(env, code, message) {
  try {
    const target = teamDbLogPath(env);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const line = new Date().toISOString() + ' ' + code + ' ' + teamDbLogPhase(env) + ' ' + message;
    fs.appendFileSync(target, line + '\n');
    let content = fs.readFileSync(target, 'utf8');
    let lines = content.split('\n').filter(function (entry) { return entry.length > 0; });
    if (lines.length > 200) lines = lines.slice(lines.length - 200);
    while (Buffer.byteLength(lines.join('\n') + '\n', 'utf8') > 65536 && lines.length > 1) lines.shift();
    content = lines.join('\n') + (lines.length > 0 ? '\n' : '');
    fs.writeFileSync(target, content);
  } catch (error) {
    /* a log failure is not a stop failure */
  }
}

function teamDbSqliteAvailable(env) {
  if (teamDbTruthy(env.AI_RULES_TEAM_DB_FORCE_FALLBACK)) return false;
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(String(process.versions.node || ''));
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (major < 22) return false;
  if (major === 22 && minor < 13) return false;
  try {
    const sqlite = require('node:sqlite');
    return typeof sqlite.DatabaseSync === 'function';
  } catch (error) {
    return false;
  }
}

function teamDbProject() {
  try {
    const env = process.env;
    if (teamDbTruthy(env.AI_RULES_TEAM_DB_DISABLE)) return;
    // Same pattern as POSTFLIGHT_SLUG_RE above: the slug is re-derived from
    // `active-task.json` on this path too, so it cannot escape the tree.
    const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    let slug = '';
    try {
      const active = JSON.parse(fs.readFileSync(path.join(process.cwd(), '.ai.local', 'team', 'active-task.json'), 'utf8'));
      slug = typeof active.slug === 'string' ? active.slug : '';
    } catch (error) {
      return;
    }
    if (!slug || slug.length > 48 || !slugPattern.test(slug)) return;
    const taskDir = path.join(process.cwd(), '.ai.local', 'team', 'tasks', slug);
    if (!fs.existsSync(path.join(taskDir, 'status.json'))) return;
    const script = path.join(process.cwd(), '.ai.local', 'scripts', 'team-db.mjs');
    if (!fs.existsSync(script)) return;
    if (!teamDbSqliteAvailable(env)) {
      process.stderr.write('team-db: projection skipped (node:sqlite unavailable); file-only mode\n');
      return;
    }
    const result = spawnSync(
      process.execPath,
      ['.ai.local/scripts/team-db.mjs', 'sync', '--slug', slug, '--quiet', '--no-rebuild', '--deadline-ms', '4500'],
      { cwd: process.cwd(), env: env, encoding: 'utf8', timeout: 5000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    if (result.error && result.error.code === 'ETIMEDOUT') {
      teamDbLogFailure(env, 'E_PROJECTION_TIMEOUT', 'projection exceeded 5000 ms and was killed');
      return;
    }
    if (result.error) {
      teamDbLogFailure(env, 'E_PROJECTION_FAILED', 'projection could not start: ' + String(result.error.code || 'unknown'));
      return;
    }
    if (typeof result.status === 'number' && result.status !== 0) {
      teamDbLogFailure(env, 'E_PROJECTION_FAILED', 'projection exited ' + result.status);
    }
  } catch (error) {
    /* the seam never fails the stop */
  }
}

teamDbProject();
// <<<team-db-projection-end>>>
// --- end TEAM_DB_PROJECTION ---------------------------------------------------

// Ratchet: off for `light` pipelines and `spike` intents. A policy skip is
// silent on purpose — a warning on every light receipt would make the
// containment warnings below unreadable.
let pipeline = null;
try {
  const teamRoot = path.join(process.cwd(), '.ai.local', 'team');
  const active = JSON.parse(fs.readFileSync(path.join(teamRoot, 'active-task.json'), 'utf8'));
  const pipelineSlug = typeof active.slug === 'string' ? active.slug : '';
  // Same pattern as `SLUG_RE` at the top of this file: `tasks/<slug>` is
  // re-derived from `active-task.json` here too, so an unchecked slug could
  // escape the tree on this path exactly as it could there.
  const POSTFLIGHT_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  if (pipelineSlug.length <= 48 && POSTFLIGHT_SLUG_RE.test(pipelineSlug)) {
    pipeline = JSON.parse(fs.readFileSync(path.join(teamRoot, 'tasks', pipelineSlug, 'pipeline.json'), 'utf8'));
  }
} catch {
  pipeline = null;
}
if (pipeline && (pipeline.profile === 'light' || pipeline.intent === 'spike')) {
  process.exit(0);
}

try {
  appendOptionalStandardsDraft(process.cwd(), input.standardsDraft);
} catch {
  // A draft failure must not fail the stop, and must not add a WARNING.
}

if (!fs.existsSync(path.join(process.cwd(), '.ai.local', 'scripts', 'run.mjs'))) {
  process.stderr.write(
    'WARNING: self-learning loop skipped: .ai.local/scripts/run.mjs is missing (install it with `npx @bonesofspring/ai-rules init <tool> --preset <stack>`)\n',
  );
  process.exit(0);
}

// Relative argv[1] + `cwd` keeps `run.mjs`'s own entry guard (pathToFileURL
// comparison) satisfied even when the project path traverses a symlink.
// SIGKILL, not the SIGTERM default: a child that ignores SIGTERM would hold the
// hook for its whole runtime while the warning below still reported 15 s.
const result = spawnSync(process.execPath, ['.ai.local/scripts/run.mjs'], {
  cwd: process.cwd(),
  encoding: 'utf8',
  timeout: 15000,
  killSignal: 'SIGKILL',
});
if (result.stdout) process.stderr.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) {
  const timedOut = result.error.code === 'ETIMEDOUT';
  process.stderr.write(
    `WARNING: self-learning loop ${timedOut ? 'timed out after 15s' : `failed: ${result.error.message}`}\n`,
  );
} else if (result.status !== 0) {
  process.stderr.write(`WARNING: self-learning loop exited ${result.status}\n`);
}
process.exit(0);
POSTFLIGHT
