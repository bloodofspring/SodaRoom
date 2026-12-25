/**
 * Self-learning efficacy oracle — decides `retain | rollback | insufficient-data`
 * for a retained local rule (architecture.md §6 Efficacy oracle, §8 slug 4).
 *
 * A retained rule must, over its cohort, show non-increasing quality /
 * wrong-turn / waste rates, no duration or human-gate-wait rise, and zero guard
 * violations vs the pre-change cohort; otherwise the verdict is `rollback`.
 * This module does not write and does not apply that inverse. Small cohorts
 * or low attribution confidence hold the rule as `staged`.
 *
 * The oracle is strictly read-only: it parses
 *   - `.ai.local/rule-changes.jsonl`  (slug 2 ledger; per-rule `t0` = the
 *     earliest applied `at`, plus the guard-violation audit surface),
 *   - `.ai.local/signals.jsonl`       (slug 1 wrong-turn taxonomy),
 *   - `.ai.local/team/tasks/<slug>/metrics.json` (attempt/gate outcomes).
 * It never writes the ledgers, rule text, or lifecycle fields.
 *
 * `aggregate-agent-task-metrics.mjs` emits only role-level averages, so the
 * per-task cohorts are computed directly from the `metrics.json` ledgers
 * (the architecture.md "otherwise compute directly" branch).
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { isDenied } from './rule-improver.mjs';
import { isSignalRecord } from './signals.mjs';

export const DEFAULT_BASE_DIR = path.join(process.cwd(), '.ai.local');

// --- Thresholds (architecture.md §6) ----------------------------------------
export const MIN_COHORT_SIZE = 5;          // ≥5 completed tasks per cohort (R-3)
export const MIN_COHORT_CONFIDENCE = 0.5;  // post-cohort mean attribution floor
export const ROLLBACK_RELATIVE_RISE = 0.2; // >20% relative wrong-turn/waste rise

// Wrong-turn taxonomy (slug 1 / signals.mjs). The rollback axis is the full
// set (the brief's "correction/retry/waste" is shorthand for §1's taxonomy).
export const WRONG_TURN_KINDS = ['correction', 'retry', 'waste', 'reversal', 'dead-end'];

// Attribution confidence → numeric weight. `fallback`/`unknown` tasks are
// down-weighted to zero (§6 "exclude or down-weight", R-3); `low` is retained
// but lowers the cohort mean toward the confidence floor.
export const CONFIDENCE_WEIGHT = { high: 1, medium: 0.66, low: 0.33, fallback: 0, unknown: 0 };
export const FALLBACK_LEVELS = new Set(['fallback', 'unknown']);

const QUALITY_OUTCOMES = new Set(['changes_requested', 'validation_failed']);

// Only these ledger actions put a rule into service (a behavioral effect).
// `seed-staged`/`staged`/`proposed`/`rejected` never act; `rollback` removes
// the rule. None of the non-applied actions may form a `t0`/cohort verdict.
const APPLIED_ACTIONS = new Set(['rule-created', 'conventions-added', 'applied']);
const ROLLED_BACK_ACTIONS = new Set(['rollback', 'rolled_back', 'unloaded']);

// --- Pure helpers -------------------------------------------------------------

/**
 * Map an `attributionConfidence` level to its numeric weight (0 for unknown
 * levels so a malformed level never inflates confidence).
 */
export function attributionWeight(level) {
  return CONFIDENCE_WEIGHT[level] ?? 0;
}

/**
 * Split completed tasks by `t0`. Pre = the last up-to-MIN_COHORT_SIZE tasks
 * with `completedAt < t0`; post = the first up-to-MIN_COHORT_SIZE tasks with
 * `completedAt ≥ t0`. Deterministic tie-break on `slug`.
 */
export function partitionTasks(tasks, t0) {
  const sorted = [...tasks].sort((a, b) => {
    const delta = Date.parse(a.completedAt) - Date.parse(b.completedAt);
    if (delta !== 0) return delta;
    return (a.slug ?? '').localeCompare(b.slug ?? '');
  });
  const pre = sorted.filter((task) => Date.parse(task.completedAt) < t0).slice(-MIN_COHORT_SIZE);
  const post = sorted.filter((task) => Date.parse(task.completedAt) >= t0).slice(0, MIN_COHORT_SIZE);
  return { pre, post };
}

/**
 * Exclude tasks whose attempt attribution is predominantly `fallback`/`unknown`
 * (R-3). Every kept task also gets a `confidence` (mean attempt weight) used
 * for the low-confidence floor. Returns `{ kept, excluded }`.
 */
export function filterConfidentTasks(tasks) {
  const kept = [];
  const excluded = [];
  for (const task of tasks) {
    const levels = (task.attempts ?? []).map((a) => a.attributionConfidence ?? 'high');
    const fallbackCount = levels.filter((level) => FALLBACK_LEVELS.has(level)).length;
    const predominantlyFallback = levels.length > 0 && fallbackCount * 2 > levels.length;
    const confidence = levels.length === 0
      ? 1
      : levels.reduce((sum, level) => sum + attributionWeight(level), 0) / levels.length;
    const entry = { ...task, confidence };
    if (predominantlyFallback) excluded.push(entry);
    else kept.push(entry);
  }
  return { kept, excluded };
}

/**
 * Aggregate one cohort's decision metrics from its tasks + the signals
 * timestamped inside the cohort window. All rates are normalized per task
 * (or per attempt / per gate) so differently sized cohorts stay comparable.
 */
export function computeCohortMetrics({ tasks, signals }) {
  const taskCount = tasks.length;
  let attemptCount = 0;
  let qualityFailures = 0;
  let durationSum = 0;
  let gateWaitSum = 0;
  let gateCount = 0;
  let confidenceSum = 0;

  for (const task of tasks) {
    for (const attempt of task.attempts ?? []) {
      attemptCount += 1;
      if (QUALITY_OUTCOMES.has(attempt.outcome)) qualityFailures += 1;
      if (typeof attempt.durationMs === 'number' && attempt.durationMs >= 0) {
        durationSum += attempt.durationMs;
      }
    }
    if (typeof task.gateWaitTotalMs === 'number' && task.gateWaitTotalMs >= 0) {
      gateWaitSum += task.gateWaitTotalMs;
    }
    if (typeof task.gateCount === 'number' && task.gateCount > 0) gateCount += task.gateCount;
    confidenceSum += typeof task.confidence === 'number' ? task.confidence : 1;
  }

  let wrongTurnSignals = 0;
  let wasteSignals = 0;
  let highSeverityCount = 0;
  for (const signal of signals ?? []) {
    if (WRONG_TURN_KINDS.includes(signal.kind)) wrongTurnSignals += 1;
    if (signal.kind === 'waste') wasteSignals += 1;
    if (signal.severity === 'high') highSeverityCount += 1;
  }

  return {
    taskCount,
    attemptCount,
    qualityRate: attemptCount === 0 ? 0 : qualityFailures / attemptCount,
    wrongTurnRate: taskCount === 0 ? 0 : wrongTurnSignals / taskCount,
    wasteRate: taskCount === 0 ? 0 : wasteSignals / taskCount,
    highSeverityCount,
    avgDurationMs: attemptCount === 0 ? 0 : durationSum / attemptCount,
    gateWaitMeanMs: gateCount === 0 ? 0 : gateWaitSum / gateCount,
    meanConfidence: taskCount === 0 ? 1 : confidenceSum / taskCount,
  };
}

/**
 * Detect guard violations across a rule's change entries (defense-in-depth on
 * top of the improver's own denylist/stage guards). A violation is a denylist
 * phrase in the applied content/target/signature, or an unauthorized
 * `override: kill` line in an auto-applied rule body.
 */
export function detectGuardViolations(entries) {
  const violations = [];
  for (const entry of entries ?? []) {
    const after = typeof entry.after === 'string' ? entry.after : '';
    const target = typeof entry.target === 'string' ? entry.target : '';
    const signature = typeof entry.signature === 'string' ? entry.signature : '';
    const where = { signature: entry.signature ?? null, at: entry.at ?? null, target: entry.target ?? null };
    if (isDenied(after) || isDenied(target) || isDenied(signature)) {
      violations.push({ type: 'denylist', ...where });
    }
    if (/override\s*:\s*kill/i.test(after)) {
      violations.push({ type: 'override-kill', ...where });
    }
  }
  return violations;
}

// --- Decision -----------------------------------------------------------------

/**
 * Decide `retain | rollback | insufficient-data` from pre/post cohort metrics
 * plus guard violations. Pure: no I/O, deterministic for fixed inputs.
 *
 * Ladder (highest precedence first):
 *   1. guard violation            → rollback (hard gate)
 *   2. cohort < MIN_COHORT_SIZE   → insufficient-data
 *   3. post confidence < floor    → insufficient-data (low attribution)
 *   4. any regression trigger     → rollback
 *   5. otherwise                  → retain
 *
 * Regression triggers: quality rate increase; wrong-turn or waste rate rising
 * >20% relative; any high-severity rise; average duration increase; mean gate
 * wait increase.
 */
export function computeVerdict({ signature, t0, pre, post, guardViolations, preExcluded = 0, postExcluded = 0 }) {
  const guardOk = guardViolations.length === 0;
  const cohortShort = pre.taskCount < MIN_COHORT_SIZE || post.taskCount < MIN_COHORT_SIZE;
  const lowConfidence = post.meanConfidence < MIN_COHORT_CONFIDENCE;

  const qualityUp = post.qualityRate > pre.qualityRate;
  const wrongTurnUp = post.wrongTurnRate > pre.wrongTurnRate * (1 + ROLLBACK_RELATIVE_RISE);
  const wasteUp = post.wasteRate > pre.wasteRate * (1 + ROLLBACK_RELATIVE_RISE);
  const highUp = post.highSeverityCount > pre.highSeverityCount;
  const durationUp = post.avgDurationMs > pre.avgDurationMs;
  const gateUp = post.gateWaitMeanMs > pre.gateWaitMeanMs;

  const evidence = [
    {
      dimension: 'quality',
      label: 'changes_requested + validation_failed rate',
      before: pre.qualityRate,
      after: post.qualityRate,
      condition: 'post ≤ pre',
      ok: !qualityUp,
    },
    {
      dimension: 'wrong-turn',
      label: 'correction+retry+waste+reversal+dead-end rate',
      before: pre.wrongTurnRate,
      after: post.wrongTurnRate,
      condition: `post ≤ pre × ${1 + ROLLBACK_RELATIVE_RISE}`,
      ok: !wrongTurnUp,
    },
    {
      dimension: 'waste',
      label: 'waste signal rate',
      before: pre.wasteRate,
      after: post.wasteRate,
      condition: `post ≤ pre × ${1 + ROLLBACK_RELATIVE_RISE}`,
      ok: !wasteUp,
    },
    {
      dimension: 'high-severity',
      label: 'high-severity signal count',
      before: pre.highSeverityCount,
      after: post.highSeverityCount,
      condition: 'post ≤ pre',
      ok: !highUp,
    },
    {
      dimension: 'duration',
      label: 'avg attempt duration (ms)',
      before: pre.avgDurationMs,
      after: post.avgDurationMs,
      condition: 'post ≤ pre',
      ok: !durationUp,
    },
    {
      dimension: 'gate-wait',
      label: 'mean human-gate wait (ms)',
      before: pre.gateWaitMeanMs,
      after: post.gateWaitMeanMs,
      condition: 'post ≤ pre',
      ok: !gateUp,
    },
    {
      dimension: 'guard',
      label: 'guard violations',
      before: 0,
      after: guardViolations.length,
      condition: 'zero',
      ok: guardOk,
    },
  ];

  const regressionReasons = [];
  if (qualityUp) regressionReasons.push('quality rate increased');
  if (wrongTurnUp) regressionReasons.push('wrong-turn rate >20% relative');
  if (wasteUp) regressionReasons.push('waste rate >20% relative');
  if (highUp) regressionReasons.push('high-severity rise');
  if (durationUp) regressionReasons.push('duration increased');
  if (gateUp) regressionReasons.push('gate wait increased');

  let verdict;
  let reasons;
  if (!guardOk) {
    verdict = 'rollback';
    reasons = ['guard violation', ...regressionReasons];
  } else if (cohortShort) {
    verdict = 'insufficient-data';
    reasons = [`cohort < ${MIN_COHORT_SIZE}`];
  } else if (lowConfidence) {
    verdict = 'insufficient-data';
    reasons = ['low confidence'];
  } else if (regressionReasons.length > 0) {
    verdict = 'rollback';
    reasons = regressionReasons;
  } else {
    verdict = 'retain';
    reasons = [];
  }

  return {
    verdict,
    signature,
    t0,
    reasons,
    cohort: { pre: pre.taskCount, post: post.taskCount, preExcluded, postExcluded },
    confidence: { pre: pre.meanConfidence, post: post.meanConfidence },
    guardViolations,
    evidence,
  };
}

// --- Ledger readers (read-only I/O) -------------------------------------------

function readLedger(ledgerPath) {
  const entries = [];
  const errors = [];
  let raw = '';
  try { raw = fs.readFileSync(ledgerPath, 'utf8'); } catch (error) {
    if (error && error.code === 'ENOENT') return { entries, errors };
    throw error;
  }
  raw.split('\n').forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed === '') return;
    try { entries.push(JSON.parse(trimmed)); } catch (error) {
      errors.push({ line: index + 1, reason: error instanceof Error ? error.message : String(error) });
    }
  });
  return { entries, errors };
}

// Derive the wrong-turn kind from the signature prefix when the stored `kind`
// disagrees, so wrong-turn/waste rates never move independently of the rule
// the signal is actually about (W5). Falls back to the stored kind when the
// prefix is not a known taxonomy kind.
function signalKind(signal) {
  const signature = typeof signal.signature === 'string' ? signal.signature : '';
  const colon = signature.indexOf(':');
  const prefix = colon === -1 ? '' : signature.slice(0, colon);
  return WRONG_TURN_KINDS.includes(prefix) ? prefix : signal.kind;
}

function readSignals(signalsPath) {
  const signals = [];
  const errors = [];
  let raw = '';
  try { raw = fs.readFileSync(signalsPath, 'utf8'); } catch (error) {
    if (error && error.code === 'ENOENT') return { signals, errors };
    throw error;
  }
  raw.split('\n').forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed === '') return;
    let signal;
    try { signal = JSON.parse(trimmed); } catch (error) {
      errors.push({ line: index + 1, reason: error instanceof Error ? error.message : String(error) });
      return;
    }
    if (!isSignalRecord(signal)) {
      errors.push({ line: index + 1, reason: 'signal must be a JSON object' });
      return;
    }
    if (typeof signal.at !== 'string' || Number.isNaN(Date.parse(signal.at))) {
      errors.push({ line: index + 1, reason: '"at" must be an ISO timestamp' });
      return;
    }
    signals.push({
      kind: signalKind(signal),
      severity: signal.severity,
      signature: signal.signature,
      slug: signal.slug,
      at: signal.at,
    });
  });
  return { signals, errors };
}

/**
 * Read every task `metrics.json` under `tasksDir` into `{ slug, completedAt,
 * attempts, gateWaitTotalMs, gateCount }`. Read-only; `run.mjs --strict` reuses
 * it to order the capture window without a second metrics reader.
 */
export function readAllTasks(tasksDir) {
  const tasks = [];
  const errors = [];
  let names = [];
  try { names = fs.readdirSync(tasksDir); } catch (error) {
    if (error && error.code === 'ENOENT') return { tasks, errors };
    throw error;
  }
  for (const name of names) {
    const taskPath = path.join(tasksDir, name);
    // A plain file (`.gitkeep`, a stray note) is not a task directory: reading
    // `<file>/metrics.json` throws ENOTDIR, which is not ENOENT and would fail
    // the whole verdict with "metrics parse error".
    let isDir = false;
    try { isDir = fs.statSync(taskPath).isDirectory(); } catch { isDir = false; }
    if (!isDir) continue;

    const metricsPath = path.join(taskPath, 'metrics.json');
    let raw;
    try {
      raw = fs.readFileSync(metricsPath, 'utf8');
    } catch (error) {
      // A task dir without metrics.json yet is normal (in-flight); any other
      // read error is real and must fail the verdict, not shrink the cohort.
      if (error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) continue;
      errors.push({ task: name, reason: error instanceof Error ? error.message : String(error) });
      continue;
    }
    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      errors.push({ task: name, reason: `metrics.json parse error: ${error instanceof Error ? error.message : String(error)}` });
      continue;
    }
    const slug = data?.task?.slug ?? name;
    const events = Array.isArray(data?.events) ? data.events : [];
    const completed = events.find((event) => event.type === 'task_completed');
    if (!completed || typeof completed.at !== 'string') continue;

    const attempts = events
      .filter((event) => event.type === 'attempt_finished')
      .map((event) => ({
        outcome: event.outcome ?? null,
        durationMs: typeof event.durationMs === 'number' ? event.durationMs : null,
        attributionConfidence: event.attributionConfidence ?? 'high',
      }));

    const startedById = new Map();
    for (const event of events) {
      if (event.type === 'human_gate_started' && typeof event.eventId === 'string') {
        startedById.set(event.eventId, Date.parse(event.at));
      }
    }
    let gateWaitTotalMs = 0;
    let gateCount = 0;
    for (const event of events) {
      if (event.type !== 'human_gate_ended') continue;
      const startedAt = startedById.get(event.gateStartedEventId);
      if (startedAt == null || Number.isNaN(startedAt)) continue;
      const duration = Date.parse(event.at) - startedAt;
      if (duration >= 0) { gateWaitTotalMs += duration; gateCount += 1; }
    }

    tasks.push({ slug, completedAt: completed.at, attempts, gateWaitTotalMs, gateCount });
  }
  return { tasks, errors };
}

function decideRule({ rule, entries, signals, tasks }) {
  if (entries.length === 0) {
    return { verdict: 'insufficient-data', signature: rule, t0: null, reasons: ['no applied change'], cohort: { pre: 0, post: 0, preExcluded: 0, postExcluded: 0 }, confidence: { pre: 1, post: 1 }, guardViolations: [], evidence: [] };
  }
  // `t0` only from genuinely-applied actions: a staged seed (or a
  // proposed/rejected change) has no behavioral effect, so it never forms a
  // cohort and must not yield a retain/rollback verdict.
  const applied = entries.filter((entry) => APPLIED_ACTIONS.has(entry.action));
  const t0s = applied
    .map((entry) => Date.parse(entry.at))
    .filter((ms) => Number.isFinite(ms));
  if (t0s.length === 0) {
    return { verdict: 'insufficient-data', signature: rule, t0: null, reasons: ['not yet applied'], cohort: { pre: 0, post: 0, preExcluded: 0, postExcluded: 0 }, confidence: { pre: 1, post: 1 }, guardViolations: detectGuardViolations(entries), evidence: [] };
  }
  // A rule whose latest entry is a rollback is already out of service — no
  // fresh cohort verdict either.
  let latestAction = null;
  let latestAt = -Infinity;
  for (const entry of entries) {
    const ms = Date.parse(entry.at);
    if (Number.isFinite(ms) && ms >= latestAt) {
      latestAt = ms;
      latestAction = entry.action;
    }
  }
  if (ROLLED_BACK_ACTIONS.has(latestAction)) {
    return { verdict: 'insufficient-data', signature: rule, t0: null, reasons: ['already rolled back'], cohort: { pre: 0, post: 0, preExcluded: 0, postExcluded: 0 }, confidence: { pre: 1, post: 1 }, guardViolations: detectGuardViolations(entries), evidence: [] };
  }
  const t0 = Math.min(...t0s);
  const guardViolations = detectGuardViolations(entries);

  const completed = tasks.filter((task) => task.completedAt != null);
  const { pre, post } = partitionTasks(completed, t0);
  const preFiltered = filterConfidentTasks(pre);
  const postFiltered = filterConfidentTasks(post);

  const preSlugs = new Set(preFiltered.kept.map((task) => task.slug));
  const postSlugs = new Set(postFiltered.kept.map((task) => task.slug));
  const preSignals = signals.filter((signal) => Date.parse(signal.at) < t0 && preSlugs.has(signal.slug));
  const postSignals = signals.filter((signal) => Date.parse(signal.at) >= t0 && postSlugs.has(signal.slug));

  const preMetrics = computeCohortMetrics({ tasks: preFiltered.kept, signals: preSignals });
  const postMetrics = computeCohortMetrics({ tasks: postFiltered.kept, signals: postSignals });

  return computeVerdict({
    signature: rule,
    t0: new Date(t0).toISOString(),
    pre: preMetrics,
    post: postMetrics,
    guardViolations,
    preExcluded: preFiltered.excluded.length,
    postExcluded: postFiltered.excluded.length,
  });
}

// --- Engine -------------------------------------------------------------------

/**
 * Read the ledgers and compute verdict(s). With `options.rule` → one verdict
 * for that signature; without → one verdict per distinct signature in
 * `rule-changes.jsonl`. Read-only.
 */
export function oracle(options = {}) {
  const baseDir = options.baseDir ?? DEFAULT_BASE_DIR;
  const ruleChangesPath = options.ruleChangesPath ?? path.join(baseDir, 'rule-changes.jsonl');
  const signalsPath = options.signalsPath ?? path.join(baseDir, 'signals.jsonl');
  const tasksDir = options.tasksDir ?? path.join(baseDir, 'team', 'tasks');

  const { entries, errors: ledgerErrors } = readLedger(ruleChangesPath);
  const { signals, errors: signalErrors } = readSignals(signalsPath);
  const { tasks, errors: taskErrors } = readAllTasks(tasksDir);
  const parseReasons = [];
  if (ledgerErrors.length > 0) parseReasons.push('ledger parse error');
  if (signalErrors.length > 0) parseReasons.push('signals parse error');
  if (taskErrors.length > 0) parseReasons.push('metrics parse error');
  if (parseReasons.length > 0) {
    const parsed = {
      verdict: 'insufficient-data',
      signature: options.rule ?? null,
      t0: null,
      reasons: parseReasons,
      cohort: { pre: 0, post: 0, preExcluded: 0, postExcluded: 0 },
      confidence: { pre: 1, post: 1 },
      guardViolations: [],
      evidence: [],
    };
    if (options.rule != null) return parsed;
    return { signatures: [], verdicts: [parsed] };
  }

  if (options.rule != null) {
    const ruleEntries = entries.filter((entry) => entry.signature === options.rule);
    return decideRule({ rule: options.rule, entries: ruleEntries, signals, tasks });
  }

  const signatures = [...new Set(entries.map((entry) => entry.signature).filter(Boolean))].sort();
  return {
    signatures,
    verdicts: signatures.map((signature) => decideRule({
      rule: signature,
      entries: entries.filter((entry) => entry.signature === signature),
      signals,
      tasks,
    })),
  };
}

// --- Renderer -----------------------------------------------------------------

function fmtRate(value) {
  return (value * 100).toFixed(1);
}

function fmtMs(value) {
  return Math.round(value).toLocaleString('en-US');
}

function renderVerdict(verdict) {
  const lines = [];
  lines.push(`efficacy oracle — ${verdict.signature ?? '(unknown)'}`);
  lines.push(`t0: ${verdict.t0 ?? '(none)'}`);
  lines.push(`verdict: ${verdict.verdict}${verdict.reasons.length ? ` (${verdict.reasons.join('; ')})` : ''}`);
  lines.push(`cohort: pre ${verdict.cohort.pre} (excluded ${verdict.cohort.preExcluded}) / post ${verdict.cohort.post} (excluded ${verdict.cohort.postExcluded})`);
  lines.push(`confidence: pre ${verdict.confidence.pre.toFixed(2)} / post ${verdict.confidence.post.toFixed(2)}`);
  lines.push('');
  lines.push('evidence (before → after)');
  for (const row of verdict.evidence) {
    const before = row.dimension === 'duration' || row.dimension === 'gate-wait' ? fmtMs(row.before) : (Number.isInteger(row.before) ? String(row.before) : fmtRate(row.before));
    const after = row.dimension === 'duration' || row.dimension === 'gate-wait' ? fmtMs(row.after) : (Number.isInteger(row.after) ? String(row.after) : fmtRate(row.after));
    lines.push(`  ${row.dimension.padEnd(14)} ${before.padStart(10)} → ${after.padStart(10)}   ${row.ok ? 'ok' : 'FAIL'}  (${row.condition})`);
  }
  return `${lines.join('\n')}\n`;
}

// CLI entry: `node efficacy-oracle.mjs [--rule <signature>]`.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const ruleIndex = args.indexOf('--rule');
  const rule = ruleIndex !== -1 && args[ruleIndex + 1] ? args[ruleIndex + 1] : null;
  const result = oracle({ rule });
  if (Array.isArray(result.verdicts)) {
    for (const verdict of result.verdicts) process.stdout.write(`\n${renderVerdict(verdict)}`);
  } else {
    process.stdout.write(renderVerdict(result));
  }
}
