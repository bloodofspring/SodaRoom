/**
 * Gate-signal derivation — the metrics→signal edge of the loop (O1b/O7a).
 *
 * Reads `metrics.json` `attempt_finished` outcomes and derives `source: gate`
 * signals **only from the closed signature map** (never from free-form metric
 * strings). Derived signals are deduped by `(slug, attemptId, kind)` against
 * the existing store (idempotent re-runs) and every text surface passes
 * `isDenied` before it is emitted (a denied derivation is skipped + reported,
 * never appended).
 *
 * Read-only over metrics: this module never writes `signals.jsonl`; the run
 * entrypoint (`run.mjs`) owns the append. Schema pinned by D-3 (see the slug
 * brief): `id = attemptId`, `at = attempt_finished.at`, `agent` correlated from
 * the sharing `attempt_started` (fallback `gate-derivation`), `severity: high`,
 * `status: proposed`, `confidence: 80` fixed, `stem` = signature body.
 */

import fs from 'node:fs';
import path from 'node:path';

import { isDenied as defaultIsDenied } from './rule-improver.mjs';
import { isSignalRecord, signalIdentityKey } from './signals.mjs';

export const DEFAULT_BASE_DIR = path.join(process.cwd(), '.ai.local');

// Closed gate-signature map (brief D-3 / architecture O1b/O7a). Only these two
// `metrics.json` outcomes derive a signal; every other outcome is ignored.
export const GATE_SIGNATURE_MAP = {
  changes_requested: { kind: 'correction', signature: 'correction:gate-changes-requested' },
  validation_failed: { kind: 'reversal', signature: 'reversal:gate-validation-failed' },
};

export const DERIVED_TARGET = '.ai.local/conventions.md';
export const DERIVED_CONFIDENCE = 80;
export const DERIVED_AGENT_FALLBACK = 'gate-derivation';

function humanize(stem) {
  return stem.replace(/-/g, ' ');
}

// Existing `(slug, id, kind)` keys already captured in the store — the D-4
// dedup surface that makes derivation idempotent. Read-only.
function readExistingKeys(signalsPath) {
  const keys = new Set();
  let raw = '';
  try {
    raw = fs.readFileSync(signalsPath, 'utf8');
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
    return keys;
  }
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    let signal;
    try { signal = JSON.parse(trimmed); } catch { continue; }
    if (!isSignalRecord(signal)) continue;
    if (typeof signal.slug === 'string' && typeof signal.id === 'string' && typeof signal.kind === 'string') {
      keys.add(signalIdentityKey(signal));
    }
  }
  return keys;
}

/**
 * Derive `source: gate` signals from every `metrics.json` under
 * `baseDir/team/tasks/*`. Returns `{ signals, skipped, errors }`.
 *
 * - `signals` — derived signals ready to append (closed map only, deduped).
 * - `skipped` — `{ slug, attemptId, kind, reason }` for denied (`denylist`)
 *   and already-captured (`dedup: already captured`) derivations.
 * - `errors` — unparseable metrics / malformed events (never a crash).
 *
 * Read-only: no `signals.jsonl` write happens here.
 */
export function deriveGateSignals({ baseDir = DEFAULT_BASE_DIR, isDenied = defaultIsDenied } = {}) {
  const tasksDir = path.join(baseDir, 'team', 'tasks');
  const signalsPath = path.join(baseDir, 'signals.jsonl');
  const existingKeys = readExistingKeys(signalsPath);

  const signals = [];
  const skipped = [];
  const errors = [];

  let names = [];
  try {
    names = fs.readdirSync(tasksDir);
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
    return { signals, skipped, errors };
  }

  for (const name of names) {
    let dirStat;
    try {
      dirStat = fs.statSync(path.join(tasksDir, name));
    } catch {
      continue;
    }
    if (!dirStat.isDirectory()) continue;
    const metricsPath = path.join(tasksDir, name, 'metrics.json');
    let raw;
    try {
      raw = fs.readFileSync(metricsPath, 'utf8');
    } catch (error) {
      // A task dir without metrics.json yet is normal (in-flight); any other
      // read error is real and reported.
      if (error && error.code === 'ENOENT') continue;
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

    const slug = typeof data?.task?.slug === 'string' && data.task.slug.length > 0 ? data.task.slug : name;
    const events = Array.isArray(data?.events) ? data.events : [];

    // `attempt_finished` carries no `agent`; correlate from the `attempt_started`
    // event sharing the same attemptId (fallback to the fixed sentinel).
    const agentById = new Map();
    for (const event of events) {
      if (event?.type === 'attempt_started' && typeof event.attemptId === 'string') {
        agentById.set(event.attemptId, typeof event.agent === 'string' && event.agent.length > 0 ? event.agent : null);
      }
    }

    for (const event of events) {
      if (event?.type !== 'attempt_finished') continue;
      const mapped = Object.hasOwn(GATE_SIGNATURE_MAP, event.outcome) ? GATE_SIGNATURE_MAP[event.outcome] : undefined;
      if (!mapped) continue; // completed / blocked / unknown → never mapped
      const attemptId = typeof event.attemptId === 'string' && event.attemptId.length > 0 ? event.attemptId : null;
      if (attemptId === null) { errors.push({ task: name, reason: 'attempt_finished missing attemptId' }); continue; }
      const at = typeof event.at === 'string' ? event.at : null;
      if (at === null || Number.isNaN(Date.parse(at))) { errors.push({ task: name, reason: 'attempt_finished missing/invalid at' }); continue; }

      const { kind, signature } = mapped;
      const stem = signature.slice(signature.indexOf(':') + 1);
      const agent = agentById.get(attemptId) || DERIVED_AGENT_FALLBACK;
      const phrase = humanize(stem);

      // D-5: every derived text surface must pass isDenied; a denied derivation
      // is skipped + reported, never appended.
      if ([signature, stem, DERIVED_TARGET, phrase].some((text) => isDenied(text))) {
        skipped.push({ slug, attemptId, kind, reason: 'denylist' });
        continue;
      }

      const key = signalIdentityKey({ slug, id: attemptId, kind });
      if (existingKeys.has(key)) {
        skipped.push({ slug, attemptId, kind, reason: 'dedup: already captured' });
        continue;
      }
      existingKeys.add(key);

      signals.push({
        id: attemptId,
        at,
        slug,
        agent,
        kind,
        severity: 'high',
        confidence: DERIVED_CONFIDENCE,
        signature,
        target: DERIVED_TARGET,
        stem,
        source: 'gate',
        status: 'proposed',
        finding_category: 'process',
      });
    }
  }

  return { signals, skipped, errors };
}
