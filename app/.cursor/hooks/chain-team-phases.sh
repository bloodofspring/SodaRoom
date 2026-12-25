#!/usr/bin/env bash
# Chains agent team steps from pipeline.json after subagentStop.
# Falls back to legacy phase-based flow when pipeline.json is absent.

set -euo pipefail

input=$(cat)

INPUT="$input" node <<'NODE'
const fs = require('fs');
const path = require('path');

const TEAM_ROOT = path.join(process.cwd(), '.cursor', 'team');

const inputRaw = process.env.INPUT || '';
let hookInput;
try {
  hookInput = JSON.parse(inputRaw);
} catch {
  process.stdout.write('{}');
  process.exit(0);
}

if (hookInput.status !== 'completed') {
  process.stdout.write('{}');
  process.exit(0);
}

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

const slug = active.slug;
if (!slug) {
  process.stdout.write('{}');
  process.exit(0);
}

const taskDir = path.join(TEAM_ROOT, 'tasks', slug);
const statusPath = path.join(taskDir, 'status.json');
const pipelinePath = path.join(taskDir, 'pipeline.json');

if (!fs.existsSync(statusPath)) {
  process.stdout.write('{}');
  process.exit(0);
}

let status;
try {
  status = JSON.parse(fs.readFileSync(statusPath, 'utf8'));
} catch {
  process.stdout.write('{}');
  process.exit(0);
}

const now = new Date().toISOString();

function writeStatus(next) {
  status = { ...status, ...next, slug, updatedAt: now };
  fs.writeFileSync(statusPath, JSON.stringify(status, null, 2) + '\n');
}

function out(message) {
  process.stdout.write(JSON.stringify({ followup_message: message }));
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
    if (!skipIfMatches(steps[i].skipIf, dir)) {
      return { step: steps[i], index: i };
    }
  }
  return null;
}

const AGENT_HANDOFF = {
  'task-analyst': (s) =>
    `Invoke task-analyst for slug "${s}". Write brief.md and decomposition.md under .cursor/team/tasks/${s}/. ` +
    `Set status.json: phase executing, state awaiting_approval if human gate applies. Do not use legacy phase analysis.`,
  debugger: (s) =>
    `Invoke debugger subagent for slug "${s}". Investigate root cause; write debug-report.md with fixApplied: true/false. ` +
    `Update status.json when done.`,
  'solution-architect': (s) =>
    `Invoke solution-architect for slug "${s}". Read brief.md; write architecture.md. Update status.json when done.`,
  'migration-specialist': (s) =>
    `Invoke migration-specialist for slug "${s}". Read brief.md; write migration-plan.md. Update status.json when done.`,
  'api-contract-reviewer': (s) =>
    `Invoke api-contract-reviewer (readonly) for slug "${s}". Write api-contract-review.md. Update status.json when done.`,
  'ci-investigator': (s) =>
    `Invoke ci-investigator for slug "${s}". Diagnose CI failure; write ci-report.md; apply minimal fix. ` +
    `Use ci-investigation skill. Update status.json when done.`,
  'feature-developer': (s) =>
    `Invoke feature-developer for slug "${s}". Read brief.md, decomposition.md, validation-report.md, review.md, architecture.md, migration-plan.md, api-contract-review.md, debug-report.md if present. ` +
    `Follow feature-delivery-workflow.mdc and reference-features.mdc. Include unit tests for mappers/logic before handoff. Update status.json when done.`,
  'build-verifier': (s) =>
    `Invoke build-verifier (readonly) for slug "${s}". Run lint:js, lint:css, type-check, and targeted unit tests from app/. ` +
    `Write validation-report.md. Set state completed or validation_failed. Do not edit production code.`,
  'accessibility-reviewer': (s) =>
    `Invoke accessibility-reviewer (readonly) for slug "${s}". Review UI diff; write a11y-review.md. Update status.json when done.`,
  'performance-auditor': (s) =>
    `Invoke performance-auditor (readonly) for slug "${s}". Write perf-report.md. Update status.json when done.`,
  'code-reviewer': (s) =>
    `Invoke code-reviewer subagent (readonly) for slug "${s}". Review git diff vs brief.md per code-review-mr.mdc. ` +
    `Update status.json when done.`,
  'security-reviewer': (s) =>
    `Invoke security-reviewer (readonly) for slug "${s}". Write security-review.md. Update status.json when done.`,
  'qa-tester': (s, scope) =>
    `Invoke qa-tester for slug "${s}"${scope ? ` (scope: ${scope})` : ''}. ` +
    `Add/update tests per brief. Follow playwright-agents.mdc. Update status.json when done.`,
  'unit-test-planner': (s) =>
    `Invoke unit-test-planner for slug "${s}". Write unit-test-plan.md. Use unit-testing skill. Update status.json when done.`,
  'unit-test-generator': (s) =>
    `Invoke unit-test-generator for slug "${s}". Implement specs from unit-test-plan.md. Use unit-testing skill. Update status.json when done.`,
  'unit-test-healer': (s) =>
    `Invoke unit-test-healer for slug "${s}". Fix failing unit tests. Use unit-testing and debug-investigation skills. Update status.json when done.`,
  'playwright-test-planner': (s) =>
    `Invoke playwright-test-planner for slug "${s}". Create/update app/__tests__/e2e/**/*.cases.md. ` +
    `Follow playwright-agents.mdc and the playwright-e2e skill. Update status.json when done.`,
  'playwright-test-generator': (s) =>
    `Invoke playwright-test-generator for slug "${s}". Generate/update *.spec.ts from matching *.cases.md. ` +
    `Use user-playwright MCP when available. Follow playwright-agents.mdc and the playwright-e2e skill. Update status.json when done.`,
  'playwright-test-healer': (s) =>
    `Invoke playwright-test-healer for slug "${s}". Fix failing/flaky e2e while preserving cases.md assertions. ` +
    `Use user-playwright MCP when available. Follow playwright-agents.mdc and debug-investigation. Update status.json when done.`,
  'tech-writer': (s) =>
    `Invoke tech-writer for slug "${s}". Write documentation.md from task artifacts. Update status.json when done.`,
};

const REVIEW_AGENTS = new Set([
  'code-reviewer',
  'accessibility-reviewer',
  'security-reviewer',
  'api-contract-reviewer',
]);

function handoffForAgent(agent, scope) {
  const fn = AGENT_HANDOFF[agent];
  return fn ? fn(slug, scope) : `Invoke ${agent} subagent for slug "${slug}". Update status.json when done.`;
}

function handoffForParallelStep(step) {
  const agents = getStepAgents(step);
  return (
    `Invoke IN PARALLEL (one message, multiple Task calls): ${agents.join(' AND ')} for slug "${slug}". ` +
    `Each agent writes its artifact and appends itself to status.json parallelCompleted when done.`
  );
}

function hasGateAfter(agent, humanGates) {
  return Array.isArray(humanGates) && humanGates.includes(`after:${agent}`);
}

function hasGateAfterStep(step, humanGates) {
  return getStepAgents(step).some((a) => hasGateAfter(a, humanGates));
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
  if (status.state === 'changes_requested' && REVIEW_AGENTS.has(status.currentAgent)) {
    writeStatus({
      currentAgent: 'feature-developer',
      state: 'in_progress',
      phase: 'executing',
      retryAfterFix: status.currentAgent,
    });
    out(
      handoffForAgent('feature-developer') +
        ` After fixes, re-run ${status.currentAgent}.`,
    );
    process.exit(0);
  }
  if (status.state === 'validation_failed' && status.currentAgent === 'build-verifier') {
    writeStatus({
      currentAgent: 'feature-developer',
      state: 'in_progress',
      phase: 'executing',
      retryAfterFix: 'build-verifier',
    });
    out(
      handoffForAgent('feature-developer') +
        ` Read validation-report.md. After fixes, re-run build-verifier.`,
    );
    process.exit(0);
  }
  if (status.state === 'completed' && status.retryAfterFix) {
    const retry = status.retryAfterFix;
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

if (!fs.existsSync(pipelinePath)) {
  legacyFlow();
}

let pipeline;
try {
  pipeline = JSON.parse(fs.readFileSync(pipelinePath, 'utf8'));
} catch {
  legacyFlow();
}

const steps = pipeline.steps || [];
if (steps.length === 0 || pipeline.autoChain === false) {
  process.stdout.write('{}');
  process.exit(0);
}

if (status.awaitingHumanGate || status.state === 'awaiting_approval') {
  process.stdout.write('{}');
  process.exit(0);
}

if (status.state === 'changes_requested' && REVIEW_AGENTS.has(status.currentAgent)) {
  const reviewer = status.currentAgent;
  writeStatus({
    currentAgent: 'feature-developer',
    state: 'in_progress',
    phase: 'executing',
    retryAfterFix: reviewer,
  });
  out(
    handoffForAgent('feature-developer') +
      ` After fixes, re-run ${reviewer}.`,
  );
  process.exit(0);
}

if (status.state === 'validation_failed' && status.currentAgent === 'build-verifier') {
  writeStatus({
    currentAgent: 'feature-developer',
    state: 'in_progress',
    phase: 'executing',
    retryAfterFix: 'build-verifier',
  });
  out(
    handoffForAgent('feature-developer') +
      ` Read validation-report.md. After fixes, re-run build-verifier.`,
  );
  process.exit(0);
}

if (status.state === 'completed' && status.retryAfterFix) {
  const retry = status.retryAfterFix;
  writeStatus({ currentAgent: retry, state: 'in_progress', retryAfterFix: null });
  out(handoffForAgent(retry));
  process.exit(0);
}

const idx = typeof status.pipelineIndex === 'number' ? status.pipelineIndex : 0;
const currentStep = steps[idx];
if (!currentStep) {
  writeStatus({ phase: 'done', state: 'completed', currentAgent: null });
  out(`Pipeline complete for "${slug}". Run /technical-retro ${slug}.`);
  process.exit(0);
}

const completedAgent = status.currentAgent || getStepAgents(currentStep)[0];
const stepAgents = getStepAgents(currentStep);

if (currentStep.parallel && stepAgents.length > 1) {
  const done = [...(status.parallelCompleted || [])];
  if (completedAgent && !done.includes(completedAgent)) {
    done.push(completedAgent);
  }
  writeStatus({ parallelCompleted: done });
  const remaining = stepAgents.filter((a) => !done.includes(a));
  if (remaining.length > 0) {
    process.stdout.write('{}');
    process.exit(0);
  }
  writeStatus({ parallelCompleted: [] });
}

if (hasGateAfterStep(currentStep, pipeline.humanGates)) {
  writeStatus({
    awaitingHumanGate: true,
    state: 'awaiting_approval',
    currentAgent: completedAgent,
  });
  process.stdout.write('{}');
  process.exit(0);
}

const next = findNextExecutableStep(steps, idx + 1, taskDir);
if (!next) {
  writeStatus({
    pipelineIndex: steps.length,
    phase: 'done',
    state: 'completed',
    currentAgent: null,
    awaitingHumanGate: false,
  });
  out(`Pipeline complete for "${slug}". Run /technical-retro ${slug}.`);
  process.exit(0);
}

const { step: nextStep, index: nextIdx } = next;
const nextAgents = getStepAgents(nextStep);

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
  out(handoffForAgent(nextAgents[0], nextStep.scope));
}
NODE
