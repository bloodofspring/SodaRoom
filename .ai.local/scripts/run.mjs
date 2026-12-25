/**
 * Single entrypoint for the in-task self-learning loop (O8b).
 *
 * Chains derive → append/validate → improve → report in one command:
 *   1. derive gate signals (read-only over metrics + store),
 *   2. append each derived signal via `appendSignal` (each acquires/releases
 *      its OWN lock),
 *   3. run the improver (`runImprover`, its own lock),
 *   4. print a combined report (derive summary + improver report + a read-only
 *      seed-backlog notice when staged seeds ≥ SEED_BACKLOG_THRESHOLD).
 *
 * No lock is held across the chain, and the loop never writes
 * `status.json` / `metrics.json`; the seed report is read-only over
 * `rules-library/`.
 *
 * Two read-only modes inspect capture without running it:
 *   `node run.mjs --status` — per signature: distinct slugs, tier + next
 *   action, last capture, malformed-line count, cohort readiness, envelope, and
 *   how many derivable signals are not in the store yet.
 *   `node run.mjs --strict` — exit 1 when capture is broken (see
 *   `CAPTURE_WINDOW`), 0 otherwise. Never passed by the chain hook: a gate must
 *   not live in a hook.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { appendSignal, groupSignatures, isSignalRecord } from './signals.mjs';
import {
  MAX_ACTIVE_RULES,
  MAX_TOTAL_LINES,
  canonicalSignature,
  collectScriptReport,
  countRulesAndLines,
  evaluateEnvelope,
  formatLessonStatus,
  loadAliasMap,
  loadCatalog,
  resolveLesson,
  runImprover,
  thresholdAction,
} from './rule-improver.mjs';
import { deriveGateSignals } from './derive-gate-signals.mjs';
import { MIN_COHORT_SIZE, oracle, readAllTasks } from './efficacy-oracle.mjs';

export const DEFAULT_BASE_DIR = path.join(process.cwd(), '.ai.local');
export const SEED_BACKLOG_THRESHOLD = 20;

// N consecutive completed tasks that produced 0 signals while gate evidence
// existed. Fixed at the Rule of Three the improver already encodes: a tunable N
// would be a knob this surface must not introduce.
export const CAPTURE_WINDOW = 3;

/**
 * Count staged seed files (`*.md`) under `libraryDir`. Read-only; returns 0
 * when the directory is absent.
 */
export function countStagedSeeds({ libraryDir } = {}) {
  let names = [];
  try {
    names = fs.readdirSync(libraryDir);
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
    return 0;
  }
  let count = 0;
  for (const name of names) {
    if (name.endsWith('.md')) count += 1;
  }
  return count;
}

/**
 * Render the combined loop report: derive summary + improver report + a
 * seed-backlog notice when `seedCount` is at/above the threshold.
 */
export function renderReport({ derived, appended, appendErrors, improver, seedCount }) {
  const denied = derived.skipped.filter((item) => item.reason === 'denylist').length;
  const deduped = derived.skipped.length - denied;
  const lines = [
    'Self-learning loop — derive → append → improve',
    '',
    `gate derivation: ${derived.signals.length} derived, ${denied} denied, ${deduped} deduped, ${derived.errors.length} errors`,
  ];
  for (const item of derived.skipped) {
    lines.push(`  - skipped ${item.slug} (${item.kind}): ${item.reason}`);
  }
  for (const error of derived.errors) {
    lines.push(`  - error: ${error.reason}`);
  }
  lines.push(`appended: ${appended.length}`);
  for (const error of appendErrors) {
    lines.push(`  - append error: ${error.signature}: ${error.reason}`);
  }
  lines.push('');
  lines.push(improver.report.trimEnd());
  if (seedCount >= SEED_BACKLOG_THRESHOLD) {
    lines.push(`seed backlog: ${seedCount} staged seeds in rules-library/ (threshold ${SEED_BACKLOG_THRESHOLD}) — human promote/prune`);
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Run the full loop. Every write (each `appendSignal`, `runImprover`) owns its
 * own lock; nothing is held across the chain. Returns the derive/append/
 * improver results, the seed count, and the combined report.
 */
export function runLoop({ baseDir = DEFAULT_BASE_DIR } = {}) {
  const signalsPath = path.join(baseDir, 'signals.jsonl');
  const libraryDir = path.join(baseDir, 'rules-library');

  const derived = deriveGateSignals({ baseDir });

  const appended = [];
  const appendErrors = [];
  for (const signal of derived.signals) {
    try {
      const result = appendSignal(signal, { signalsPath, dedup: true });
      if (result.appended) appended.push(signal);
      else {
        derived.skipped.push({
          slug: signal.slug,
          attemptId: signal.id,
          kind: signal.kind,
          reason: 'dedup: already captured',
        });
      }
    } catch (error) {
      appendErrors.push({ signature: signal.signature, reason: error instanceof Error ? error.message : String(error) });
    }
  }

  const improver = runImprover({ baseDir });

  const seedCount = countStagedSeeds({ libraryDir });

  return {
    derived,
    appended,
    appendErrors,
    improver,
    seedCount,
    report: renderReport({ derived, appended, appendErrors, improver, seedCount }),
  };
}

// --- Read-only inspection (`--status`, `--strict`) -----------------------------

/** `{ [signature]: iso }` of the newest valid signal per signature. Read-only. */
function lastCaptureBySignature({ signalsPath }) {
  const latest = new Map();
  let raw = '';
  try {
    raw = fs.readFileSync(signalsPath, 'utf8');
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
    return latest;
  }
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    let signal;
    try { signal = JSON.parse(trimmed); } catch { continue; }
    if (!isSignalRecord(signal)) continue;
    if (typeof signal.signature !== 'string' || typeof signal.at !== 'string') continue;
    if (signal.status === 'rejected' || signal.status === 'rolled_back') continue;
    const previous = latest.get(signal.signature);
    if (!previous || Date.parse(signal.at) > Date.parse(previous)) latest.set(signal.signature, signal.at);
  }
  return latest;
}

/** Render the read-only `--status` report. Never writes. */
/** Signals per canonical signature for read-only lesson resolution. */
function signalsByCanonicalSignature({ signalsPath, canonical }) {
  const bySignature = new Map();
  let raw = '';
  try {
    raw = fs.readFileSync(signalsPath, 'utf8');
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
    return bySignature;
  }
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    let signal;
    try {
      signal = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (!isSignalRecord(signal)) continue;
    if (signal.status === 'rejected' || signal.status === 'rolled_back') continue;
    let groupSignature;
    try {
      groupSignature = canonical(signal.signature);
    } catch {
      continue;
    }
    const list = bySignature.get(groupSignature) ?? [];
    list.push(signal);
    bySignature.set(groupSignature, list);
  }
  return bySignature;
}

export function statusReport({ baseDir = DEFAULT_BASE_DIR } = {}) {
  const signalsPath = path.join(baseDir, 'signals.jsonl');
  const rulesDir = path.join(baseDir, 'rules');
  const conventionsPath = path.join(baseDir, 'conventions.md');
  // The engine resolves lesson paths against the overlay's project root, so
  // the status report must use the same root or it reports a different lesson.
  const rootDir = path.dirname(baseDir);
  const aliasPath = path.join(baseDir, 'signature-aliases.json');
  const catalogPath = path.join(baseDir, 'signature-catalog.json');

  const storeExists = fs.existsSync(signalsPath);
  const aliasLoad = loadAliasMap(aliasPath);
  const canonical = (signature) => canonicalSignature(signature, aliasLoad.aliases);
  const { groups, errors } = groupSignatures({ signalsPath, canonical });
  const catalogLoad = loadCatalog(catalogPath);
  const scriptReport = collectScriptReport(rootDir);
  const scriptNames = scriptReport.names;
  const signalsByGroup = signalsByCanonicalSignature({ signalsPath, canonical });
  const lastCapture = lastCaptureBySignature({ signalsPath });
  const storeLineCount = groups.reduce((total, group) => total + group.count, 0);
  const storeState = !storeExists
    ? 'absent — no .ai.local/signals.jsonl yet (capture never ran)'
    : storeLineCount === 0 && errors.length > 0
      ? `malformed — 0 readable signals, ${errors.length} malformed line(s)`
      : storeLineCount === 0
        ? 'empty — 0 signals captured'
        : `ok — ${storeLineCount} signal(s), ${errors.length} malformed line(s)`;

  // The engine fails closed on an unreadable rule; the read-only report must
  // still print, so the envelope degrades to `unreadable` instead of throwing.
  let envelope;
  let envelopeState;
  try {
    envelope = countRulesAndLines({ rulesDir, conventionsPath });
    envelopeState = evaluateEnvelope({ ruleCount: envelope.ruleCount, lineCount: envelope.lineCount });
  } catch (error) {
    envelope = { ruleCount: 0, lineCount: 0 };
    envelopeState = { reason: `unreadable — ${error instanceof Error ? error.message : String(error)}` };
  }
  const pending = deriveGateSignals({ baseDir }).signals.length;

  const lines = ['Self-learning loop — status (read-only)', ''];
  lines.push(`store: ${storeState}`);
  lines.push(`pending derivations: ${pending}` + (pending > 0 ? ' (evidence not captured yet)' : ''));
  lines.push(
    `envelope: ${envelope.ruleCount}/${MAX_ACTIVE_RULES} rules, ${envelope.lineCount}/${MAX_TOTAL_LINES} lines — ${envelopeState.reason}`,
  );
  for (const error of errors) {
    lines.push(`  - malformed store line ${error.line}: ${error.reason}`);
  }
  for (const error of scriptReport.errors) {
    lines.push(`  - package scripts: ${error}`);
  }
  if (catalogLoad.error) {
    lines.push(`  - signature catalog: ${catalogLoad.error}`);
  }

  if (groups.length === 0) {
    lines.push('');
    lines.push('no signatures captured yet — `node .ai.local/scripts/run.mjs` derives them from metrics.json');
    return `${lines.join('\n')}\n`;
  }

  for (const group of groups) {
    const { tier, action } = thresholdAction(group.distinctSlugCount);
    const verdict = oracle({ baseDir, rule: group.signature });
    const ready = verdict.cohort.pre >= MIN_COHORT_SIZE && verdict.cohort.post >= MIN_COHORT_SIZE;
    lines.push('');
    lines.push(`${group.signature} — tier ${tier} → ${action}`);
    lines.push(`  slugs: ${group.distinctSlugCount} (threshold 3)`);
    lines.push(`  last capture: ${lastCapture.get(group.signature) ?? '(none)'}`);
    lines.push(`  errors: ${errors.length}`);
    lines.push(
      `  cohort: pre ${verdict.cohort.pre} / post ${verdict.cohort.post} — ${ready ? 'ready' : `not ready (needs >= ${MIN_COHORT_SIZE} per side)`}; oracle: ${verdict.verdict}`,
    );
    const lesson = resolveLesson({
      signals: signalsByGroup.get(group.signature) ?? [],
      rootDir,
      catalogEntry: catalogLoad.entries[group.signature] ?? null,
      scriptNames,
    });
    lines.push(`  ${formatLessonStatus(lesson)}`);
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Capture health over the last `window` completed tasks. Read-only: no lock, no
 * append, no improve. `broken` is true only when every task in a full window
 * produced 0 signals **and** either the store is absent or one of those tasks
 * carries a mappable gate outcome — three clean `completed` runs never map to a
 * signature, so they must not read as a broken capture.
 */
export function captureHealth({ baseDir = DEFAULT_BASE_DIR, window = CAPTURE_WINDOW } = {}) {
  const signalsPath = path.join(baseDir, 'signals.jsonl');
  const storeExists = fs.existsSync(signalsPath);
  const { tasks } = readAllTasks(path.join(baseDir, 'team', 'tasks'));
  const completed = tasks
    .filter((task) => typeof task.completedAt === 'string' && !Number.isNaN(Date.parse(task.completedAt)))
    .sort((left, right) => Date.parse(right.completedAt) - Date.parse(left.completedAt));
  const windowSlugs = completed.slice(0, window).map((task) => task.slug);

  const capturedSlugs = new Set();
  if (storeExists) {
    for (const line of fs.readFileSync(signalsPath, 'utf8').split('\n')) {
      const trimmed = line.trim();
      if (trimmed === '') continue;
      try {
        const signal = JSON.parse(trimmed);
        if (isSignalRecord(signal) && typeof signal.slug === 'string') capturedSlugs.add(signal.slug);
      } catch { /* a malformed line is reported by --status, not counted here */ }
    }
  }

  const derived = deriveGateSignals({ baseDir });
  const mappableSlugs = new Set([
    ...derived.signals.map((signal) => signal.slug),
    ...derived.skipped.map((item) => item.slug),
  ]);

  const windowHasSignals = windowSlugs.some((slug) => capturedSlugs.has(slug));
  const windowHasGateEvidence = windowSlugs.some((slug) => mappableSlugs.has(slug));
  const fullWindow = windowSlugs.length === window;
  const broken = fullWindow && !windowHasSignals && (!storeExists || windowHasGateEvidence);

  return {
    broken,
    window,
    windowSlugs,
    storeExists,
    windowHasGateEvidence,
    pendingDerivations: derived.signals.length,
  };
}

export function strictReport(health) {
  const lines = ['Self-learning loop — strict', ''];
  lines.push(`window: ${health.windowSlugs.length}/${health.window} completed task(s) — ${health.windowSlugs.join(', ') || '(none)'}`);
  lines.push(`store: ${health.storeExists ? 'present' : 'absent'}`);
  lines.push(`pending derivations: ${health.pendingDerivations}`);
  lines.push(
    `gate evidence in window: ${health.windowHasGateEvidence ? 'yes' : 'no'}`,
  );
  if (health.windowSlugs.length < health.window) {
    lines.push(`verdict: OK — fewer than ${health.window} completed tasks, capture cannot be judged yet`);
  } else if (health.broken) {
    lines.push(
      health.storeExists
        ? `verdict: CAPTURE BROKEN — ${health.window} consecutive completed tasks produced 0 signals while gate evidence exists`
        : `verdict: CAPTURE BROKEN — no signals store after ${health.window} completed tasks (capture never ran)`,
    );
  } else {
    lines.push('verdict: OK — capture is live');
  }
  return `${lines.join('\n')}\n`;
}

const CLI_USAGE = `Usage: node .ai.local/scripts/run.mjs [--status | --strict]

  (no flag)   run derive → append → improve and print the combined report
  --status    read-only report: per-signature slugs, tier, next action, last
              capture, errors, cohort readiness, envelope, pending derivations
  --strict    read-only capture check; exit 1 when capture is broken

Both inspection modes are write-free and must not be invoked by the chain hook.
`;

// CLI entry: `node run.mjs` runs the loop; `--status` / `--strict` inspect it.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    process.stdout.write(runLoop().report);
  } else if (args.length === 1 && args[0] === '--status') {
    process.stdout.write(statusReport());
  } else if (args.length === 1 && args[0] === '--strict') {
    const health = captureHealth();
    process.stdout.write(strictReport(health));
    process.exitCode = health.broken ? 1 : 0;
  } else {
    process.stderr.write(CLI_USAGE);
    process.exitCode = 2;
  }
}
