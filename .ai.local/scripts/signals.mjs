/**
 * Self-learning signal store: append-only JSON-Lines ledger + signature grouper.
 *
 * Captures recurring agent mistakes (wrong-turn taxonomy) so the in-task
 * rule-improvement loop can enforce a machine-checkable Rule of Three
 * (>=2 distinct tasks → edit; >=3 → new rule). See
 * `.ai.local/team/tasks/self-learning-agents/architecture.md` §1.
 *
 * Concurrency: writes to `.ai.local/signals.jsonl` go through the exclusive
 * lock (`.ai.local/scripts/lock.mjs`) and a temp-file + atomic rename. The
 * store is never partially written. Derived rows re-check `(slug, id, kind)`
 * under that lock (`appendSignal` `dedup`).
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { acquireLock, releaseLock } from './lock.mjs';

const SIGNALS_FILE = 'signals.jsonl';
export const DEFAULT_SIGNALS_PATH = path.join(process.cwd(), '.ai.local', SIGNALS_FILE);

const KINDS = ['correction', 'retry', 'waste', 'reversal', 'dead-end'];
const SEVERITIES = ['high', 'med', 'low'];
const SOURCES = ['self-review', 'gate', 'technical-retro', 'user'];
const STATUSES = ['proposed', 'staged', 'applied', 'rolled_back', 'rejected'];

// Shared kebab-case issue body (no leading/trailing/consecutive hyphens). The
// signature (`signals.mjs`) and the rule stem (`rule-improver.mjs`) must agree
// on this shape so a signal that passes signature validation can never fail
// stem validation later (or vice versa) — see ADR 0001 guard 1.
const ISSUE_BODY = '[a-z0-9]+(?:-[a-z0-9]+)*';
export const ISSUE_BODY_RE = new RegExp(`^${ISSUE_BODY}$`);

// Canonical dedup key: `kind:normalized-issue`. The issue body is the shared
// kebab pattern bounded to 2..63 chars. The fixed kind vocabulary + length
// bound guard the injection surface (architecture.md §5).
export const SIGNATURE_RE = new RegExp(`^(?:${KINDS.join('|')}):(?=[a-z0-9-]{2,63}$)${ISSUE_BODY}$`);

const KEBAB_RE = ISSUE_BODY_RE;
const SIGNAL_KEYS = [
  'id', 'at', 'slug', 'agent', 'kind', 'severity', 'confidence', 'signature',
  'target', 'stem', 'source', 'status', 'finding_category', 'paths', 'command',
];

const PATH_RE = /^[A-Za-z0-9_./-]+$/;
const COMMAND_RE = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,63}$/;

export function isRepoRelativePath(item) {
  if (typeof item !== 'string' || item.length === 0 || item.length > 200) return false;
  const parts = item.split('/');
  return (
    PATH_RE.test(item)
    && !item.startsWith('/')
    && !item.endsWith('/')
    && !parts.includes('..')
    && !parts.includes('.')
  );
}

export function isScriptCommandName(value) {
  return typeof value === 'string' && COMMAND_RE.test(value);
}

function validateSlots(signal) {
  if (signal.paths !== undefined) {
    if (!Array.isArray(signal.paths) || signal.paths.length < 1 || signal.paths.length > 8) {
      throw new Error('"paths" must be an array of 1..8 repo-relative paths');
    }
    for (const item of signal.paths) {
      if (!isRepoRelativePath(item)) {
        throw new Error(`"paths" entry is not a repo-relative path: ${item}`);
      }
    }
  }
  if (signal.command !== undefined && signal.command !== null) {
    if (!isScriptCommandName(signal.command)) {
      throw new Error('"command" must be a script name or null');
    }
  }
}

/** Optional defect class of a retro signal; absent on rows written before the field existed. */
export const FINDING_CATEGORIES = ['correctness', 'contract', 'perf', 'hygiene', 'process'];

/** A parsed journal line that can be field-accessed. `JSON.parse('null')` is not one. */
export function isSignalRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Identity used to dedup a derived gate signal: one row per slug + attempt + kind. */
export function signalIdentityKey(signal) {
  return `${signal.slug}\u0000${signal.id}\u0000${signal.kind}`;
}

function journalHasIdentity(raw, key) {
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    let value;
    try { value = JSON.parse(trimmed); } catch { continue; }
    if (!isSignalRecord(value)) continue;
    if (typeof value.slug !== 'string' || typeof value.id !== 'string' || typeof value.kind !== 'string') continue;
    if (signalIdentityKey(value) === key) return true;
  }
  return false;
}

function requireString(signal, key) {
  if (typeof signal[key] !== 'string' || signal[key].length === 0) {
    throw new Error(`"${key}" must be a non-empty string`);
  }
}

/**
 * Validate a signal against the stable field contract. Throws on any
 * malformed, missing, or unknown field; never writes.
 */
export function validateSignal(signal) {
  if (signal === null || typeof signal !== 'object' || Array.isArray(signal)) {
    throw new Error('signal must be a JSON object');
  }
  for (const key of Object.keys(signal)) {
    if (!SIGNAL_KEYS.includes(key)) throw new Error(`unknown field "${key}"`);
  }
  requireString(signal, 'id');
  requireString(signal, 'agent');
  requireString(signal, 'target');
  if (typeof signal.at !== 'string' || Number.isNaN(Date.parse(signal.at))) {
    throw new Error('"at" must be an ISO timestamp');
  }
  if (typeof signal.slug !== 'string' || !KEBAB_RE.test(signal.slug)) {
    throw new Error('"slug" must be kebab-case');
  }
  if (!KINDS.includes(signal.kind)) throw new Error(`"kind" must be one of: ${KINDS.join(' | ')}`);
  if (!SEVERITIES.includes(signal.severity)) throw new Error(`"severity" must be one of: ${SEVERITIES.join(' | ')}`);
  if (!Number.isInteger(signal.confidence) || signal.confidence < 0 || signal.confidence > 100) {
    throw new Error('"confidence" must be an integer in 0..100');
  }
  if (typeof signal.signature !== 'string' || !SIGNATURE_RE.test(signal.signature)) {
    throw new Error(`"signature" must match ${SIGNATURE_RE}`);
  }
  if (!signal.signature.startsWith(`${signal.kind}:`)) {
    throw new Error(`"signature" must start with "${signal.kind}:"`);
  }
  if (signal.stem !== null && (typeof signal.stem !== 'string' || signal.stem.length === 0)) {
    throw new Error('"stem" must be null or a non-empty string');
  }
  if (!SOURCES.includes(signal.source)) throw new Error(`"source" must be one of: ${SOURCES.join(' | ')}`);
  if (!STATUSES.includes(signal.status)) throw new Error(`"status" must be one of: ${STATUSES.join(' | ')}`);
  if (signal.finding_category !== undefined && !FINDING_CATEGORIES.includes(signal.finding_category)) {
    throw new Error(`"finding_category" must be one of: ${FINDING_CATEGORIES.join(' | ')}`);
  }
  validateSlots(signal);
}

/**
 * Append one validated signal to the JSON-Lines store under the exclusive lock.
 * Returns `{ path, signal, appended }`. `appended` is false only when `dedup`
 * is set and the journal already contains the same `(slug, id, kind)` — that
 * check runs after the lock is held, so two overlapping derivations cannot
 * both append. Throws on an invalid signal or lock timeout.
 */
export function appendSignal(signal, { signalsPath = DEFAULT_SIGNALS_PATH, dedup = false } = {}) {
  validateSignal(signal);
  const lockPath = `${signalsPath}.lock`;
  const token = acquireLock(lockPath);
  try {
    let existing = '';
    try {
      existing = fs.readFileSync(signalsPath, 'utf8');
    } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error;
    }
    if (dedup && journalHasIdentity(existing, signalIdentityKey(signal))) {
      return { path: signalsPath, signal, appended: false };
    }
    const temporary = `${signalsPath}.${process.pid}.${Date.now()}.tmp`;
    const fd = fs.openSync(temporary, 'w');
    try {
      fs.writeSync(fd, existing + `${JSON.stringify(signal)}\n`);
      try { fs.fsyncSync(fd); } catch {}
    } finally {
      try { fs.closeSync(fd); } catch (error) {
        try { fs.unlinkSync(temporary); } catch { /* the close error is the one to surface */ }
        throw error;
      }
    }
    fs.renameSync(temporary, signalsPath);
    return { path: signalsPath, signal, appended: true };
  } finally {
    releaseLock(lockPath, token);
  }
}

/**
 * Mark every `proposed`/`staged` signal carrying `signature` as `status:
 * applied` (idempotent, under the advisory lock). Called by the improver after
 * it actually writes a mutation, so a later rejection/rollback can flip the
 * status and `groupSignatures` will exclude it from re-qualifying (W4).
 */
export function markSignalsApplied(signature, { signalsPath = DEFAULT_SIGNALS_PATH, canonical = (value) => value } = {}) {
  const lockPath = `${signalsPath}.lock`;
  const token = acquireLock(lockPath);
  try {
    let raw;
    try {
      raw = fs.readFileSync(signalsPath, 'utf8');
    } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error;
      return;
    }
    const lines = raw.split('\n');
    let changed = false;
    const updated = lines.map((line) => {
      if (line.trim() === '') return line;
      let signal;
      try { signal = JSON.parse(line); } catch { return line; }
      if (!isSignalRecord(signal)) return line;
      let groupSignature;
      try {
        groupSignature = canonical(signal.signature);
      } catch {
        return line;
      }
      if (
        groupSignature === signature
        && (signal.status === 'proposed' || signal.status === 'staged')
      ) {
        signal.status = 'applied';
        changed = true;
      }
      return JSON.stringify(signal);
    });
    if (!changed) return;
    const temporary = `${signalsPath}.${process.pid}.${Date.now()}.tmp`;
    const fd = fs.openSync(temporary, 'w');
    try {
      fs.writeSync(fd, updated.join('\n'));
      try { fs.fsyncSync(fd); } catch {}
    } finally {
      try { fs.closeSync(fd); } catch {}
    }
    fs.renameSync(temporary, signalsPath);
  } finally {
    releaseLock(lockPath, token);
  }
}

/**
 * Mark every non-`rejected` signal carrying `signature` as `status:
 * rolled_back` (idempotent, under the advisory lock).
 */
export function markSignalsRolledBack(signature, { signalsPath = DEFAULT_SIGNALS_PATH, canonical = (value) => value } = {}) {
  const lockPath = `${signalsPath}.lock`;
  const token = acquireLock(lockPath);
  try {
    let raw;
    try {
      raw = fs.readFileSync(signalsPath, 'utf8');
    } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error;
      return;
    }
    const lines = raw.split('\n');
    let changed = false;
    const updated = lines.map((line) => {
      if (line.trim() === '') return line;
      let signal;
      try { signal = JSON.parse(line); } catch { return line; }
      if (!isSignalRecord(signal)) return line;
      let groupSignature;
      try {
        groupSignature = canonical(signal.signature);
      } catch {
        return line;
      }
      if (groupSignature === signature && signal.status !== 'rejected') {
        signal.status = 'rolled_back';
        changed = true;
      }
      return JSON.stringify(signal);
    });
    if (!changed) return;
    const temporary = `${signalsPath}.${process.pid}.${Date.now()}.tmp`;
    const fd = fs.openSync(temporary, 'w');
    try {
      fs.writeSync(fd, updated.join('\n'));
      try { fs.fsyncSync(fd); } catch {}
    } finally {
      try { fs.closeSync(fd); } catch {}
    }
    fs.renameSync(temporary, signalsPath);
  } finally {
    releaseLock(lockPath, token);
  }
}

/**
 * Read the store, group valid signals by `signature`, and count distinct
 * `slug`s per signature (Rule-of-Three input). `rejected` and `rolled_back`
 * lines are valid but not counted. Malformed lines are returned in `errors`,
 * never silently dropped.
 *
 * Returns `{ groups, errors }`; each group is
 * `{ signature, distinctSlugCount, slugs, count }`.
 */
export function groupSignatures({ signalsPath = DEFAULT_SIGNALS_PATH, canonical = (signature) => signature } = {}) {
  let raw;
  try {
    raw = fs.readFileSync(signalsPath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return { groups: [], errors: [] };
    throw error;
  }
  const groups = new Map();
  const errors = [];
  raw.split('\n').forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed === '') return;
    let signal;
    try {
      signal = JSON.parse(trimmed);
      validateSignal(signal);
    } catch (error) {
      errors.push({ line: index + 1, reason: error instanceof Error ? error.message : String(error) });
      return;
    }
    if (signal.status === 'rejected' || signal.status === 'rolled_back') return;
    let groupSignature;
    try {
      groupSignature = canonical(signal.signature);
    } catch (error) {
      errors.push({
        line: index + 1,
        reason: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    if (typeof groupSignature !== 'string' || !SIGNATURE_RE.test(groupSignature)) {
      errors.push({
        line: index + 1,
        reason: `canonical signature must match ${SIGNATURE_RE}`,
      });
      return;
    }
    const entry = groups.get(groupSignature) ?? { signature: groupSignature, slugs: new Set(), count: 0 };
    entry.slugs.add(signal.slug);
    entry.count += 1;
    groups.set(groupSignature, entry);
  });
  return {
    groups: [...groups.values()]
      .map((entry) => ({
        signature: entry.signature,
        distinctSlugCount: entry.slugs.size,
        slugs: [...entry.slugs].sort(),
        count: entry.count,
      }))
      .sort((a, b) => a.signature.localeCompare(b.signature)),
    errors,
  };
}

// --- Append CLI (O1a) ---------------------------------------------------------

const CLI_USAGE = `Usage: node .ai.local/scripts/signals.mjs --append <json|file>

Append one signal to .ai.local/signals.jsonl under the advisory lock.

  --append <json>       inline JSON signal object (the arg starts with '{')
  --append <file>       path to a file containing a single JSON signal object

The signal is validated via validateSignal then appended via appendSignal.
Exits non-zero on invalid input and leaves the store untouched.
`;

// CLI entry: `node signals.mjs --append <json|file>`. Reuses `validateSignal` +
// `appendSignal`; the capture write stays byte-identical to the library path.
//
// The `-e`/`--eval` exclusion keeps this from firing when the module is loaded
// as a library by an eval child that passes this path as `process.argv[1]`
// (the concurrency suite's `import(process.argv[1])` pattern) — that is a
// library import, not a CLI invocation.
if (
  process.argv[1]
  && import.meta.url === pathToFileURL(process.argv[1]).href
  && !process.execArgv.some((flag) => flag === '-e' || flag === '--eval')
) {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== '--append') {
    process.stderr.write(CLI_USAGE);
    process.exitCode = 1;
  } else {
    const value = args[1];
    try {
      const signal = value.startsWith('{')
        ? JSON.parse(value)
        : JSON.parse(fs.readFileSync(value, 'utf8'));
      appendSignal(signal);
      process.stdout.write(`${JSON.stringify(signal)}\n`);
    } catch (error) {
      process.stderr.write(`error: ${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    }
  }
}
