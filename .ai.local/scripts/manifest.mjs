/**
 * Deterministic writer for `.ai.local/team/tasks/<slug>/artifact-manifest.json`.
 *
 * The manifest is a whole-file merge target: producers rewrite it, so a
 * substring/replace edit over a reconstructed JSON fragment fails as soon as a
 * parallel producer writes or `updatedAt` moves. This CLI does read → merge by
 * entry id → atomic write under the shared exclusive lock, which is the only
 * supported write path for producers and the hook's stall hint.
 *
 * Commands:
 *   init   --slug <slug>                                   create the skeleton when absent
 *   upsert --slug <slug> --id <id> --producer <agent> …     merge one owned entry + receipt
 *   get    --slug <slug> --id <id>                         print one entry
 *   check  --slug <slug>                                   validate; exit 1 on schema problems, 2 on an unreadable file
 *
 * Exit codes: 0 ok, 1 usage/validation, 2 unreadable manifest (invalid JSON or a
 * non-array `artifacts`); nothing is written on 2.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { acquireLock, releaseLock } from './lock.mjs';

export const MANIFEST_FILE = 'artifact-manifest.json';
export const DEFAULT_TEAM_ROOT = path.join(process.cwd(), '.ai.local', 'team');
const TEAM_DB_MIN_NODE = '22.13.0';
const TEAM_DB_UNAVAILABLE_LINE = `team-db: node:sqlite unavailable (requires Node >= ${TEAM_DB_MIN_NODE}); file-only mode`;

const ARTIFACT_STATUSES = ['planned', 'in_progress', 'completed', 'blocked', 'superseded'];
const TERMINAL_STATUSES = new Set(['completed', 'blocked', 'superseded']);
// The hook compacts a closed entry's body into `archive/<date>/` only for `completed`.
const ARCHIVABLE_STATUSES = new Set(['completed', 'superseded']);
const OUTCOMES = ['completed', 'blocked', 'changes_requested', 'validation_failed'];
// An outcome implies the artifact status: `blocked` and the two blocking review
// outcomes are non-advancing, so they land on `blocked` (agent-artifact-contracts).
// `superseded` stays a lifecycle override on top of any receipt.
const OUTCOME_STATUS = {
  completed: 'completed',
  blocked: 'blocked',
  changes_requested: 'blocked',
  validation_failed: 'blocked',
};

const USAGE = `usage:
  manifest.mjs init   --slug <slug> [--root <team-dir>]
  manifest.mjs upsert --slug <slug> --id <id> --producer <agent> [--status <status>]
                      [--outcome <outcome>] [--summary "<text>"] [--paths a.md,b.md]
                      [--evidence c.md] [--acs AC-1,AC-2] [--tasks T1,T2]
                      [--attempt <attemptId>] [--root <team-dir>]
  manifest.mjs get    --slug <slug> --id <id> [--root <team-dir>]
  manifest.mjs check  --slug <slug> [--root <team-dir>]`;

const fail = (message, code = 1) => {
  const error = new Error(message);
  error.exitCode = code;
  throw error;
};

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const describeShape = (value) => {
  if (value === undefined) return 'no "artifacts" key';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  return `a ${typeof value}`;
};

const parseArgs = (argv) => {
  const [command, ...rest] = argv;
  const flags = {};
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (!token.startsWith('--')) fail(`unexpected argument "${token}"`);
    const [name, inline] = token.slice(2).split('=');
    if (inline !== undefined) {
      flags[name] = inline;
      continue;
    }
    const next = rest[index + 1];
    if (next === undefined || next.startsWith('--')) fail(`flag --${name} needs a value`);
    flags[name] = next;
    index += 1;
  }
  return { command, flags };
};

const csv = (value) =>
  (value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

export const manifestPath = (slug, teamRoot = DEFAULT_TEAM_ROOT) =>
  path.join(teamRoot, 'tasks', slug, MANIFEST_FILE);

/**
 * Task-directory-relative path guard; mirrors the hook's receipt rejection.
 * `status` scopes the archive ban: the hook relocates a closed entry's body to
 * `archive/<date>/` and rewrites that entry's `authoritativePaths`, so only an
 * open entry is required to cite current files.
 */
export function assertAuthoritativePath(value, status) {
  if (typeof value !== 'string' || value.trim() === '') fail('authoritativePaths entries must be non-empty strings');
  const candidate = value.trim();
  if (path.isAbsolute(candidate)) {
    fail(`authoritativePaths must be relative to the task directory, got absolute "${candidate}"`);
  }
  // Normalize before judging, or `reports/../../x.md` and `./archive/x.md` slip
  // past the guards written for `../x.md` and `archive/x.md`.
  const normalized = path.posix.normalize(candidate.split(path.sep).join('/'));
  if (normalized === '.' || normalized === '') {
    fail(`authoritativePaths must name a file inside the task directory, got "${candidate}"`);
  }
  if (normalized === '..' || normalized.startsWith('../')) {
    fail(`authoritativePaths must stay inside the task directory, got "${candidate}"`);
  }
  if (normalized.startsWith('.ai.local/team/tasks/')) {
    fail(
      `authoritativePaths are task-relative ("brief.md"), got the repo-root form "${candidate}" — use evidencePaths for anything outside the task directory`,
    );
  }
  if ((normalized === 'archive' || normalized.startsWith('archive/')) && !ARCHIVABLE_STATUSES.has(status)) {
    fail(
      `authoritativePaths must point at current files, got archived "${candidate}" — only a completed or superseded entry may cite archive/`,
    );
  }
  return normalized;
}

const skeleton = (slug) => ({
  schemaVersion: 1,
  slug,
  updatedAt: new Date().toISOString(),
  artifacts: [],
});

/**
 * Read the manifest; `{ manifest, exists }`. Returns the file as parsed, without
 * repairing it. Throws exitCode 2 on invalid JSON or a non-array `artifacts`, so a
 * corrupt file can never be blessed by `check` and then rewritten by `upsert`.
 * An empty `artifacts` array exists only in the skeleton for a new manifest.
 */
export function readManifest(slug, teamRoot = DEFAULT_TEAM_ROOT) {
  const filePath = manifestPath(slug, teamRoot);
  if (!fs.existsSync(filePath)) return { manifest: skeleton(slug), exists: false, filePath };
  const raw = fs.readFileSync(filePath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    fail(
      `${filePath}: invalid JSON (${error.message}). Re-read the file and repair it before retrying; nothing was written.`,
      2,
    );
  }
  if (!isRecord(parsed)) fail(`${filePath}: top level must be an object`, 2);
  if (parsed.entries !== undefined) {
    process.stderr.write(
      `WARNING: ${filePath} has a top-level "entries" key; the schema reads only "artifacts". ` +
        'Re-run the merge with this writer to drop the stray key.\n',
    );
  }
  if (!Array.isArray(parsed.artifacts)) {
    fail(
      `${filePath}: "artifacts" must be an array, got ${describeShape(parsed.artifacts)}. ` +
        'Repair the file by hand (merge the artifact entries into the array) and retry; nothing was written.',
      2,
    );
  }
  return { manifest: parsed, exists: true, filePath };
}

/** Atomic whole-file write: temp file in the same directory, then rename. */
export function writeManifestSync(filePath, manifest) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const fd = fs.openSync(temporary, 'w');
  try {
    fs.writeSync(fd, `${JSON.stringify(manifest, null, 2)}\n`);
    try { fs.fsyncSync(fd); } catch { /* a platform without fsync still renames the complete write */ }
  } finally {
    try { fs.closeSync(fd); } catch (error) {
      try { fs.unlinkSync(temporary); } catch { /* the close error is the one to surface */ }
      throw error;
    }
  }
  fs.renameSync(temporary, filePath);
}

function mergeEntry(manifest, entry) {
  const index = manifest.artifacts.findIndex((item) => isRecord(item) && item.id === entry.id);
  const previous = index >= 0 ? manifest.artifacts[index] : null;
  const now = new Date().toISOString();
  const timestamps = {
    ...(isRecord(previous?.timestamps) ? previous.timestamps : {}),
    createdAt: previous?.timestamps?.createdAt || now,
    updatedAt: now,
  };
  const merged = {
    ...(previous || {}),
    ...entry,
    timestamps,
  };
  // A reopened entry carries no receipt. The previous terminal receipt and its
  // `completedAt` are stale: keeping them makes `check` reject the manifest
  // ("status contradicts receipt.outcome") even though the writer produced it.
  if (!entry.receipt) {
    delete merged.receipt;
    delete timestamps.completedAt;
  } else if (TERMINAL_STATUSES.has(entry.status)) {
    timestamps.completedAt = now;
  }
  if (index >= 0) manifest.artifacts[index] = merged;
  else manifest.artifacts.push(merged);
  return merged;
}

/**
 * Merge one owned entry into the manifest. Exported for fixtures; the CLI is
 * the supported entry point.
 */
export function upsertManifestEntry({ slug, entry, teamRoot = DEFAULT_TEAM_ROOT }) {
  const { manifest, filePath } = readManifest(slug, teamRoot);
  delete manifest.entries;
  manifest.schemaVersion = manifest.schemaVersion || 1;
  // The task directory owns the slug: a manifest copied from another task is
  // repaired here instead of failing `check` with no repair path.
  manifest.slug = slug;
  const merged = mergeEntry(manifest, entry);
  manifest.updatedAt = new Date().toISOString();
  writeManifestSync(filePath, manifest);
  return { filePath, entry: merged };
}

/* ------------------------- post-receipt projection seam ------------------------- */

/**
 * The projection seam. Mirrors the `TEAM_DB_PROJECTION` block in
 * `chain-team-phases.sh.tmpl`; the duplication is deliberate — the hook block
 * runs inside a shell heredoc and cannot import, and this module must not import
 * a `team-db` module so an install without them still works.
 *
 * Runs only after the manifest is durable and the receipt line is printed. It
 * never throws, never changes the exit code, and never writes a task file.
 */
const TEAM_DB_TRUTHY = (value) => {
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
};

const TEAM_DB_LOG_PHASE = (env) => {
  const value = typeof env.AI_RULES_TEAM_DB_SEAM === 'string' ? env.AI_RULES_TEAM_DB_SEAM.trim() : '';
  return value === 'hook' || value === 'receipt' || value === 'cli' || value === 'serve' ? value : 'receipt';
};

const teamDbLogPath = (env) => {
  const override = typeof env.AI_RULES_TEAM_DB_LOG === 'string' ? env.AI_RULES_TEAM_DB_LOG.trim() : '';
  if (override) return path.resolve(override);
  return path.join(process.cwd(), '.ai.local', 'team', 'team-db-errors.log');
};

/** One line per failure; newest 200 lines and at most 64 KiB, no prompt body. */
const logProjectionFailure = (env, code, message) => {
  try {
    const target = teamDbLogPath(env);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.appendFileSync(target, `${new Date().toISOString()} ${code} ${TEAM_DB_LOG_PHASE(env)} ${message}\n`);
    let lines = fs.readFileSync(target, 'utf8').split('\n').filter((entry) => entry.length > 0);
    if (lines.length > 200) lines = lines.slice(lines.length - 200);
    while (Buffer.byteLength(`${lines.join('\n')}\n`, 'utf8') > 65536 && lines.length > 1) lines.shift();
    fs.writeFileSync(target, lines.length > 0 ? `${lines.join('\n')}\n` : '');
  } catch {
    /* a log failure is not a receipt failure */
  }
};

let sqliteProbe = null;
const teamDbSqliteAvailable = (env) => {
  if (TEAM_DB_TRUTHY(env.AI_RULES_TEAM_DB_FORCE_FALLBACK)) return false;
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(String(process.versions.node || ''));
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (major < 22) return false;
  if (major === 22 && minor < 13) return false;
  if (sqliteProbe !== null) return sqliteProbe;
  try {
    const sqlite = createRequire(import.meta.url)('node:sqlite');
    sqliteProbe = typeof sqlite.DatabaseSync === 'function';
  } catch {
    sqliteProbe = false;
  }
  return sqliteProbe;
};

export function projectAfterReceipt({ slug, teamRoot = DEFAULT_TEAM_ROOT, env = process.env }) {
  try {
    if (TEAM_DB_TRUTHY(env.AI_RULES_TEAM_DB_DISABLE)) return;
    const script = path.join(process.cwd(), '.ai.local', 'scripts', 'team-db.mjs');
    if (!fs.existsSync(script)) return;
    if (!teamDbSqliteAvailable(env)) {
      process.stderr.write(`${TEAM_DB_UNAVAILABLE_LINE}\n`);
      return;
    }
    const result = spawnSync(
      process.execPath,
      ['.ai.local/scripts/team-db.mjs', 'sync', '--slug', slug, '--quiet', '--no-rebuild', '--deadline-ms', '4500', '--root', teamRoot],
      { cwd: process.cwd(), env, encoding: 'utf8', timeout: 5000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    if (result.error && result.error.code === 'ETIMEDOUT') {
      logProjectionFailure(env, 'E_PROJECTION_TIMEOUT', 'projection exceeded 5000 ms and was killed');
      return;
    }
    if (result.error) {
      logProjectionFailure(env, 'E_PROJECTION_FAILED', `projection could not start: ${String(result.error.code || 'unknown')}`);
      return;
    }
    if (typeof result.status === 'number' && result.status !== 0) {
      logProjectionFailure(env, 'E_PROJECTION_FAILED', `projection exited ${result.status}`);
    }
  } catch {
    /* the seam never fails a receipt */
  }
}

const buildEntry = (flags, slug) => {
  const id = flags.id;
  const producer = flags.producer;
  if (!id) fail('--id is required');
  if (!producer) fail('--producer is required');
  const outcome = flags.outcome;
  if (outcome && !OUTCOMES.includes(outcome)) fail(`--outcome must be one of ${OUTCOMES.join(' | ')}`);
  const impliedStatus = outcome ? OUTCOME_STATUS[outcome] : null;
  const status = flags.status || impliedStatus || 'in_progress';
  if (!ARTIFACT_STATUSES.includes(status)) fail(`--status must be one of ${ARTIFACT_STATUSES.join(' | ')}`);
  if (impliedStatus && status !== impliedStatus && status !== 'superseded') {
    fail(`--status ${status} contradicts --outcome ${outcome}; use --status ${impliedStatus} (superseded is also allowed)`);
  }
  if (TERMINAL_STATUSES.has(status) && !outcome) fail(`--outcome is required when --status is ${status}`);
  const authoritativePaths = csv(flags.paths).map((value) => assertAuthoritativePath(value, status));
  if (authoritativePaths.length === 0) fail('--paths is required (comma-separated task-relative paths)');
  const entry = {
    id,
    producer,
    status,
    authoritativePaths,
    acceptanceCriteriaIds: csv(flags.acs),
    taskIds: csv(flags.tasks),
  };
  if (outcome) {
    entry.receipt = {
      outcome,
      summary: flags.summary || `${producer} ${outcome} (${id})`,
      evidencePaths: csv(flags.evidence).length > 0 ? csv(flags.evidence) : authoritativePaths,
    };
    if (flags.attempt) entry.receipt.attemptId = flags.attempt;
    if (flags.claim) entry.receipt.claim = flags.claim;
    if (flags['context-files']) entry.receipt.contextFiles = csv(flags['context-files']);
  }
  return entry;
};

/** Schema check used by `check` and by fixtures. Returns a list of problem strings. */
export function validateManifest(manifest, slug) {
  const problems = [];
  if (!isRecord(manifest)) return ['top level must be an object'];
  if (manifest.schemaVersion !== 1) problems.push('schemaVersion must be 1');
  if (manifest.slug !== slug) problems.push(`slug must match the task directory ("${slug}")`);
  if (typeof manifest.updatedAt !== 'string' || Number.isNaN(Date.parse(manifest.updatedAt))) {
    problems.push('updatedAt must be an ISO 8601 timestamp');
  }
  // readManifest already rejects a non-array file; keep the contract check for direct callers.
  if (!Array.isArray(manifest.artifacts)) return [...problems, 'artifacts must be an array'];
  if (manifest.entries !== undefined) problems.push('top-level "entries" is not part of the schema; merge into "artifacts"');
  const seen = new Set();
  manifest.artifacts.forEach((entry, index) => {
    const at = `artifacts[${index}]`;
    if (!isRecord(entry)) {
      problems.push(`${at} must be an object`);
      return;
    }
    if (typeof entry.id !== 'string' || entry.id === '') problems.push(`${at}.id is required`);
    else if (seen.has(entry.id)) problems.push(`${at}.id "${entry.id}" is duplicated`);
    else seen.add(entry.id);
    if (typeof entry.producer !== 'string' || entry.producer === '') problems.push(`${at}.producer is required`);
    if (!ARTIFACT_STATUSES.includes(entry.status)) {
      if (OUTCOMES.includes(entry.status)) {
        // A receipt outcome was written into `status`. Name the repair command:
        // the writer cannot fix a foreign entry, so the owner must.
        const expected = OUTCOME_STATUS[entry.status];
        const producer = typeof entry.producer === 'string' && entry.producer !== '' ? entry.producer : '<missing>';
        problems.push(
          `${at}.status "${entry.status}" is a receipt outcome, not an artifact status. Rewrite the entry: "manifest.mjs upsert --slug ${slug} --id ${entry.id} --producer ${producer} --status ${expected} --outcome ${entry.status} --paths <path>"`,
        );
      } else {
        problems.push(`${at}.status must be one of ${ARTIFACT_STATUSES.join(' | ')}`);
      }
    }
    if (!Array.isArray(entry.authoritativePaths) || entry.authoritativePaths.length === 0) {
      problems.push(`${at}.authoritativePaths must be a non-empty array`);
    } else {
      for (const value of entry.authoritativePaths) {
        try {
          assertAuthoritativePath(value, entry.status);
        } catch (error) {
          problems.push(`${at} (producer "${entry.producer}") authoritativePaths: ${error.message}`);
        }
      }
    }
    for (const key of ['acceptanceCriteriaIds', 'taskIds']) {
      if (!Array.isArray(entry[key])) problems.push(`${at}.${key} must be an array (may be empty)`);
    }
    if (!isRecord(entry.timestamps) || typeof entry.timestamps.updatedAt !== 'string') {
      problems.push(`${at}.timestamps.updatedAt is required`);
    }
    if (TERMINAL_STATUSES.has(entry.status)) {
      if (!isRecord(entry.receipt) || !OUTCOMES.includes(entry.receipt.outcome)) {
        problems.push(`${at}.receipt.outcome is required when status is ${entry.status}`);
      }
    }
    if (
      isRecord(entry.receipt) &&
      OUTCOMES.includes(entry.receipt.outcome) &&
      ARTIFACT_STATUSES.includes(entry.status) &&
      entry.status !== OUTCOME_STATUS[entry.receipt.outcome] &&
      entry.status !== 'superseded'
    ) {
      const expected = OUTCOME_STATUS[entry.receipt.outcome];
      problems.push(
        `${at}.status "${entry.status}" contradicts receipt.outcome "${entry.receipt.outcome}"; expected "${expected}" — rewrite the entry with "manifest.mjs upsert --slug ${slug} --id ${entry.id} --status ${expected} --outcome ${entry.receipt.outcome}"`,
      );
    }
  });
  return problems;
}

export function runCli(argv) {
  const { command, flags } = parseArgs(argv);
  if (!command || command === '--help' || command === 'help') {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const slug = flags.slug;
  if (!slug) fail('--slug is required');
  const teamRoot = flags.root ? path.resolve(flags.root) : DEFAULT_TEAM_ROOT;
  const taskDir = path.join(teamRoot, 'tasks', slug);

  if (command === 'init') {
    const filePath = manifestPath(slug, teamRoot);
    fs.mkdirSync(taskDir, { recursive: true });
    // Same lock as `upsert`, plus a re-check under it: a concurrent producer that
    // wrote entries first must not be replaced by the empty skeleton.
    const lockPath = path.join(taskDir, '.manifest.lock');
    const token = acquireLock(lockPath, { timeoutMs: 5000 });
    let created = false;
    try {
      if (!fs.existsSync(filePath)) {
        writeManifestSync(filePath, skeleton(slug));
        created = true;
      }
    } finally {
      releaseLock(lockPath, token);
    }
    process.stdout.write(created ? `${filePath} created\n` : `${filePath} already exists; left untouched\n`);
    return 0;
  }

  if (command === 'get') {
    if (!flags.id) fail('--id is required');
    const { manifest } = readManifest(slug, teamRoot);
    const entry = manifest.artifacts.find((item) => isRecord(item) && item.id === flags.id);
    if (!entry) fail(`no artifact entry with id "${flags.id}" in ${manifestPath(slug, teamRoot)}`, 2);
    process.stdout.write(`${JSON.stringify(entry, null, 2)}\n`);
    return 0;
  }

  if (command === 'check') {
    const { manifest, filePath, exists } = readManifest(slug, teamRoot);
    if (!exists) fail(`${filePath} does not exist; run "manifest.mjs init --slug ${slug}" first`);
    const problems = validateManifest(manifest, slug);
    if (problems.length > 0) {
      for (const problem of problems) process.stdout.write(`${filePath}: ${problem}\n`);
      return 1;
    }
    process.stdout.write(`${filePath}: ok (${manifest.artifacts.length} entries)\n`);
    return 0;
  }

  if (command === 'upsert') {
    const entry = buildEntry(flags, slug);
    fs.mkdirSync(taskDir, { recursive: true });
    const lockPath = path.join(taskDir, '.manifest.lock');
    const token = acquireLock(lockPath, { timeoutMs: 5000 });
    let result;
    try {
      result = upsertManifestEntry({ slug, entry, teamRoot });
    } finally {
      releaseLock(lockPath, token);
    }
    process.stdout.write(
      `${result.filePath}: ${result.entry.id} → ${result.entry.status}` +
        `${result.entry.receipt ? ` (${result.entry.receipt.outcome})` : ''}\n`,
    );
    // AC-3.5: a completed receipt has its row when the caller sees success, so
    // the child is bounded-synchronous and starts only after the durable write.
    projectAfterReceipt({ slug, teamRoot });
    return 0;
  }

  fail(`unknown command "${command}"\n${USAGE}`);
  return 1;
}

const invokedDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    // Compare realpaths: a tmpdir / symlinked checkout path would otherwise
    // skip the CLI silently while still exiting 0.
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();
if (invokedDirectly) {
  try {
    process.exitCode = runCli(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = error.exitCode || 1;
  }
}
