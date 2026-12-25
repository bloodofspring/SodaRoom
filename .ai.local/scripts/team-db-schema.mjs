/**
 * Schema, migrations and connection handling for the `.ai.local/team` SQLite
 * projection.
 *
 * The database is a rebuildable projection: files stay authoritative, so every
 * schema change that cannot be migrated is repaired by moving the old file
 * aside and recreating it. `node:sqlite` is probed at runtime; there is no
 * top-level import, so this module loads on a runtime that does not ship it.
 *
 * Error codes are part of the contract (`E_MIGRATION_CHECKSUM`,
 * `E_MIGRATION_DRIFT`, `E_MIGRATION_FAILED`, `E_SCHEMA_NEWER`,
 * `E_SCHEMA_MISMATCH`, `E_SCHEMA_REBUILD_FAILED`, `E_DB_CORRUPT`,
 * `E_DB_BUSY`, `E_DB_MISSING`, `E_SCHEMA_OUTDATED`); each carries the process
 * exit code the CLI must use.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

/** Node floor for the unflagged `node:sqlite` module. */
export const MIN_NODE = '22.13.0';
export const MIN_NODE_MAJOR = 22;
export const MIN_NODE_MINOR = 13;

export const DB_FILE = 'team.db';
export const DB_ENGINE = 'sqlite';
export const SEARCH_TABLE = 'search_fts';
export const SEARCH_MODE_FTS5 = 'fts5';
export const SEARCH_MODE_LIKE = 'like';
export const INDEX_UNAVAILABLE_LINE = `team-db: node:sqlite unavailable (requires Node >= ${MIN_NODE}); file-only mode`;

export const DEFAULT_TEAM_ROOT = path.join(process.cwd(), '.ai.local', 'team');

const SQL = String.raw;

export const BASE_SQL = SQL`
CREATE TABLE schema_migrations (
  version    INTEGER PRIMARY KEY,
  name       TEXT    NOT NULL,
  checksum   TEXT    NOT NULL,
  applied_at TEXT    NOT NULL
) STRICT;

CREATE TABLE schema_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

CREATE TABLE tasks (
  slug                TEXT PRIMARY KEY,
  title               TEXT,
  intent              TEXT,
  profile             TEXT,
  spec_mode           TEXT,
  complexity          TEXT,
  phase               TEXT,
  state               TEXT,
  pipeline_index      INTEGER,
  current_agent       TEXT,
  awaiting_human_gate INTEGER NOT NULL DEFAULT 0,
  metrics_run_id      TEXT,
  routing_summary     TEXT,
  routing_json        TEXT,
  context_budget      TEXT,
  plan_revision       TEXT,
  step_count          INTEGER,
  start_at            TEXT,
  end_at              TEXT,
  updated_at          TEXT,
  projected_at        TEXT    NOT NULL,
  last_seen_at        TEXT    NOT NULL,
  content_hash        TEXT    NOT NULL,
  file_count          INTEGER NOT NULL DEFAULT 0,
  document_bytes      INTEGER NOT NULL DEFAULT 0,
  parse_error_count   INTEGER NOT NULL DEFAULT 0,
  first_seen_at       TEXT    NOT NULL,
  absent_at           TEXT
) STRICT;

CREATE TABLE pipeline_steps (
  task_slug         TEXT    NOT NULL REFERENCES tasks(slug) ON DELETE CASCADE,
  step_index        INTEGER NOT NULL,
  label             TEXT,
  scope             TEXT,
  model             TEXT,
  skip_if           TEXT,
  parallel          INTEGER NOT NULL DEFAULT 0,
  depends_on_json   TEXT,
  task_ids_json     TEXT,
  write_scopes_json TEXT,
  PRIMARY KEY (task_slug, step_index)
) STRICT;

CREATE TABLE pipeline_step_agents (
  task_slug  TEXT    NOT NULL,
  step_index INTEGER NOT NULL,
  ordinal    INTEGER NOT NULL,
  agent      TEXT    NOT NULL,
  PRIMARY KEY (task_slug, step_index, ordinal),
  FOREIGN KEY (task_slug, step_index)
    REFERENCES pipeline_steps(task_slug, step_index) ON DELETE CASCADE
) STRICT;

CREATE TABLE attempts (
  attempt_id             TEXT PRIMARY KEY,
  task_slug              TEXT    NOT NULL REFERENCES tasks(slug) ON DELETE CASCADE,
  step_index             INTEGER,
  step_label             TEXT,
  agent                  TEXT,
  role                   TEXT,
  attempt_no             INTEGER,
  wave_id                TEXT,
  parallel_group_id      TEXT,
  started_at             TEXT,
  finished_at            TEXT,
  duration_ms            INTEGER,
  outcome                TEXT,
  source                 TEXT,
  attribution_confidence TEXT,
  is_current             INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE events (
  event_id               TEXT PRIMARY KEY,
  task_slug              TEXT    NOT NULL REFERENCES tasks(slug) ON DELETE CASCADE,
  seq                    INTEGER NOT NULL,
  type                   TEXT    NOT NULL,
  at                     TEXT,
  attempt_id             TEXT,
  step_index             INTEGER,
  step_label             TEXT,
  agent                  TEXT,
  role                   TEXT,
  attempt_no             INTEGER,
  outcome                TEXT,
  gate_started_event_id  TEXT,
  wave_id                TEXT,
  parallel_group_id      TEXT,
  duration_ms            INTEGER,
  source                 TEXT,
  attribution_confidence TEXT,
  payload_json           TEXT    NOT NULL
) STRICT;

CREATE TABLE gates (
  start_event_id TEXT PRIMARY KEY,
  task_slug      TEXT NOT NULL REFERENCES tasks(slug) ON DELETE CASCADE,
  started_at     TEXT,
  end_event_id   TEXT,
  ended_at       TEXT,
  duration_ms    INTEGER
) STRICT;

CREATE TABLE artifacts (
  task_slug           TEXT    NOT NULL REFERENCES tasks(slug) ON DELETE CASCADE,
  artifact_id         TEXT    NOT NULL,
  producer            TEXT,
  status              TEXT,
  outcome             TEXT,
  summary             TEXT,
  receipt_attempt_id  TEXT,
  created_at          TEXT,
  updated_at          TEXT,
  completed_at        TEXT,
  ac_ids_json         TEXT    NOT NULL DEFAULT '[]',
  task_ids_json       TEXT    NOT NULL DEFAULT '[]',
  PRIMARY KEY (task_slug, artifact_id)
) STRICT;

CREATE TABLE artifact_paths (
  task_slug   TEXT    NOT NULL,
  artifact_id TEXT    NOT NULL,
  kind        TEXT    NOT NULL CHECK (kind IN ('authoritative', 'evidence')),
  ordinal     INTEGER NOT NULL,
  path        TEXT    NOT NULL,
  PRIMARY KEY (task_slug, artifact_id, kind, ordinal),
  FOREIGN KEY (task_slug, artifact_id)
    REFERENCES artifacts(task_slug, artifact_id) ON DELETE CASCADE
) STRICT;

CREATE TABLE prompts (
  task_slug   TEXT    NOT NULL REFERENCES tasks(slug) ON DELETE CASCADE,
  seq         INTEGER NOT NULL,
  source      TEXT,
  command     TEXT,
  captured_at TEXT,
  language    TEXT,
  content     TEXT    NOT NULL,
  sha256      TEXT    NOT NULL,
  bytes       INTEGER NOT NULL,
  PRIMARY KEY (task_slug, seq)
) STRICT;

CREATE TABLE review_ledger (
  task_slug   TEXT NOT NULL REFERENCES tasks(slug) ON DELETE CASCADE,
  row_id      TEXT NOT NULL,
  at          TEXT,
  source      TEXT,
  summary     TEXT,
  fair        TEXT,
  disposition TEXT,
  evidence    TEXT,
  signature   TEXT,
  PRIMARY KEY (task_slug, row_id)
) STRICT;

CREATE TABLE outcomes (
  task_slug       TEXT PRIMARY KEY REFERENCES tasks(slug) ON DELETE CASCADE,
  goal_achieved   TEXT,
  value           TEXT,
  review_total    INTEGER,
  review_fair     INTEGER,
  review_rejected INTEGER,
  review_open     INTEGER,
  review_rework   INTEGER,
  body            TEXT NOT NULL,
  sha256          TEXT NOT NULL
) STRICT;

CREATE TABLE documents (
  task_slug       TEXT    NOT NULL REFERENCES tasks(slug) ON DELETE CASCADE,
  path            TEXT    NOT NULL,
  sha256          TEXT,
  bytes           INTEGER,
  media_type      TEXT    NOT NULL,
  is_text         INTEGER NOT NULL DEFAULT 1,
  content         TEXT,
  content_omitted TEXT,
  parse_error     TEXT,
  projected_at    TEXT    NOT NULL,
  PRIMARY KEY (task_slug, path)
) STRICT;

CREATE TABLE sync_runs (
  run_id      INTEGER PRIMARY KEY AUTOINCREMENT,
  mode        TEXT    NOT NULL,
  started_at  TEXT    NOT NULL,
  finished_at TEXT,
  inserted    INTEGER NOT NULL DEFAULT 0,
  updated     INTEGER NOT NULL DEFAULT 0,
  unchanged   INTEGER NOT NULL DEFAULT 0,
  failed      INTEGER NOT NULL DEFAULT 0,
  absent      INTEGER NOT NULL DEFAULT 0,
  pruned      INTEGER NOT NULL DEFAULT 0,
  rebuilt     INTEGER NOT NULL DEFAULT 0,
  exit_code   INTEGER,
  error       TEXT
) STRICT;

CREATE INDEX idx_tasks_state        ON tasks(state);
CREATE INDEX idx_tasks_intent       ON tasks(intent);
CREATE INDEX idx_tasks_profile      ON tasks(profile);
CREATE INDEX idx_tasks_updated      ON tasks(updated_at DESC);
CREATE INDEX idx_tasks_absent       ON tasks(absent_at);
CREATE INDEX idx_attempts_task_step ON attempts(task_slug, step_index, attempt_no);
CREATE INDEX idx_attempts_agent     ON attempts(agent);
CREATE INDEX idx_attempts_started   ON attempts(started_at);
CREATE INDEX idx_events_task_at     ON events(task_slug, at);
CREATE INDEX idx_events_task_type   ON events(task_slug, type);
CREATE INDEX idx_events_attempt     ON events(attempt_id);
CREATE INDEX idx_events_type        ON events(type);
CREATE INDEX idx_gates_task         ON gates(task_slug, started_at);
CREATE INDEX idx_artifacts_status   ON artifacts(status);
CREATE INDEX idx_artifacts_producer ON artifacts(producer);
CREATE INDEX idx_artifact_paths     ON artifact_paths(task_slug, path);
CREATE INDEX idx_prompts_task       ON prompts(task_slug, seq);
CREATE INDEX idx_documents_sha      ON documents(sha256);
CREATE INDEX idx_sync_runs_started  ON sync_runs(started_at DESC);

CREATE VIEW attempt_timeline AS
SELECT task_slug, attempt_id, agent, role, step_index, step_label,
       attempt_no AS attempt, started_at, finished_at, duration_ms, outcome,
       source, attribution_confidence, is_current
FROM attempts
ORDER BY task_slug, step_index, attempt_no;
`;

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

/**
 * Ordered, immutable migrations. The literal checksum is verified before any
 * DDL runs; a mismatch means the SQL changed without a new migration.
 */
export const MIGRATIONS = [
  {
    version: 1,
    name: '0001-init',
    sql: BASE_SQL,
    checksum: '2f642c80d1049a1f90fffbccab603f12f4b8f5b7fc4eed7d9a3a018d70669b5f',
  },
];

/** Highest migration version shipped by this module. */
export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

/**
 * A named failure. `code` is stable, `exitCode` is what the CLI returns.
 * Database-level failures exit 2, load-time checksum failures exit 1, and a
 * deadline or a busy database used by the hook path exits 4.
 */
export class TeamDbError extends Error {
  constructor(code, message, exitCode = 2) {
    super(`${code}: ${message}`);
    this.name = 'TeamDbError';
    this.code = code;
    this.exitCode = exitCode;
    this.detail = message;
  }
}

export const teamDbFail = (code, message, exitCode = 2) => {
  throw new TeamDbError(code, message, exitCode);
};

const isTruthy = (value) => {
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
};

export const isKillSwitchSet = (env = process.env) => isTruthy(env.AI_RULES_TEAM_DB_DISABLE);

const parseNodeVersion = (version) => {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(String(version || ''));
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
};

const meetsSqliteFloor = (version) => {
  const parsed = parseNodeVersion(version);
  if (!parsed) return false;
  if (parsed.major > MIN_NODE_MAJOR) return true;
  if (parsed.major < MIN_NODE_MAJOR) return false;
  return parsed.minor >= MIN_NODE_MINOR;
};

/**
 * Probe `node:sqlite` without importing it statically. Returns the module or
 * `null`; the test seam `AI_RULES_TEAM_DB_FORCE_FALLBACK` forces `null`.
 */
export function loadSqlite(env = process.env) {
  if (isTruthy(env.AI_RULES_TEAM_DB_FORCE_FALLBACK)) return null;
  if (!meetsSqliteFloor(process.versions.node)) return null;
  try {
    const required = createRequire(import.meta.url);
    const sqlite = required('node:sqlite');
    return typeof sqlite?.DatabaseSync === 'function' ? sqlite : null;
  } catch {
    return null;
  }
}

export const isSqliteAvailable = (env = process.env) => loadSqlite(env) !== null;

/**
 * Verify every in-code migration checksum. Separate from module load so a
 * fixture can hand in a tampered array and observe `E_MIGRATION_CHECKSUM`.
 */
export function verifyCodeChecksums(migrations = MIGRATIONS) {
  for (const migration of migrations) {
    const digest = sha256(migration.sql);
    if (!/^[0-9a-f]{64}$/.test(migration.checksum) || digest !== migration.checksum) {
      teamDbFail(
        'E_MIGRATION_CHECKSUM',
        `migration ${migration.version} (${migration.name}) checksum mismatch: code has ${digest}, literal is ${migration.checksum}`,
        1,
      );
    }
  }
}

export const pragmaValue = (db, pragma) => {
  const row = db.prepare(`PRAGMA ${pragma}`).get();
  if (!row) return null;
  const values = Object.values(row);
  return values.length > 0 ? values[0] : null;
};

export function configureConnection(db, options = {}) {
  // The busy timeout must be set before the first lock-taking pragma: two first
  // projections both create the file, and a default 0 ms timeout turns the
  // WAL switch on the loser into an immediate SQLITE_BUSY.
  db.exec('PRAGMA busy_timeout=5000');
  // WAL is persistent. Only switch a freshly created database; re-issuing the
  // switch on every open needs an exclusive lock and would wait the whole busy
  // timeout behind another connection's transaction for no state change.
  if (options.setWal) db.exec('PRAGMA journal_mode=WAL');
  db.exec('PRAGMA foreign_keys=ON');
  db.exec('PRAGMA synchronous=NORMAL');
}

export function readPragmas(db) {
  return {
    journalMode: pragmaValue(db, 'journal_mode'),
    busyTimeout: pragmaValue(db, 'busy_timeout'),
    foreignKeys: pragmaValue(db, 'foreign_keys'),
    synchronous: pragmaValue(db, 'synchronous'),
  };
}

export const readUserVersion = (db) => Number(pragmaValue(db, 'user_version') || 0);

const tableExists = (db, name) =>
  Boolean(
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(name),
  );

export function listAppliedMigrations(db) {
  if (!tableExists(db, 'schema_migrations')) return [];
  return db
    .prepare('SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version')
    .all()
    .map((row) => ({ ...row }));
}

const assertNoDrift = (applied, migrations) => {
  const byVersion = new Map(migrations.map((migration) => [migration.version, migration]));
  for (const row of applied) {
    const migration = byVersion.get(Number(row.version));
    if (!migration) {
      teamDbFail(
        'E_MIGRATION_DRIFT',
        `database has migration ${row.version} (${row.name}) that this code does not ship`,
        1,
      );
    }
    if (row.checksum !== migration.checksum) {
      teamDbFail(
        'E_MIGRATION_DRIFT',
        `applied migration ${row.version} checksum ${row.checksum} does not match code ${migration.checksum}`,
        1,
      );
    }
  }
};

/**
 * Apply ordered migrations in one transaction each. A failing migration rolls
 * back completely; `PRAGMA user_version` moves inside the same transaction.
 */
export function applyMigrations(db, migrations = MIGRATIONS) {
  verifyCodeChecksums(migrations);
  const maxVersion = migrations[migrations.length - 1].version;
  const current = readUserVersion(db);
  if (current > maxVersion) {
    teamDbFail('E_SCHEMA_NEWER', `database schema v${current} is newer than code v${maxVersion}`, 2);
  }
  const applied = listAppliedMigrations(db);
  assertNoDrift(applied, migrations);
  const appliedVersions = new Set(applied.map((row) => Number(row.version)));
  let count = 0;
  for (const migration of migrations) {
    if (migration.version <= current) continue;
    if (appliedVersions.has(migration.version)) continue;
    const appliedAt = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      // Two first projections can both read user_version 0 before either writes.
      // The write lock serializes them, so re-read inside the transaction: the
      // loser must see the winner's rows and skip instead of replaying DDL.
      if (readUserVersion(db) >= migration.version) {
        db.exec('COMMIT');
        continue;
      }
      if (listAppliedMigrations(db).some((row) => Number(row.version) === migration.version)) {
        db.exec('COMMIT');
        continue;
      }
      db.exec(migration.sql);
      db.prepare(
        'INSERT INTO schema_migrations(version, name, checksum, applied_at) VALUES (?, ?, ?, ?)',
      ).run(migration.version, migration.name, migration.checksum, appliedAt);
      db.exec(`PRAGMA user_version = ${Number(migration.version)}`);
      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* the transaction may already be gone; the original error is the finding */
      }
      teamDbFail(
        'E_MIGRATION_FAILED',
        `migration ${migration.version} (${migration.name}) failed and rolled back: ${error.message}`,
        2,
      );
    }
    count += 1;
  }
  return count;
}

/**
 * FTS5 is a runtime capability, not a schema version. A runtime without it
 * keeps the table untouched (when present) and records `like` in `schema_meta`.
 */
export function ensureSearchIndex(db, options = {}) {
  const forced = options.searchMode === SEARCH_MODE_LIKE || options.searchMode === 'like';
  if (forced) {
    writeSchemaMeta(db, 'search', SEARCH_MODE_LIKE);
    return SEARCH_MODE_LIKE;
  }
  try {
    db.exec(
      `CREATE VIRTUAL TABLE IF NOT EXISTS ${SEARCH_TABLE} USING fts5(
         task_slug UNINDEXED,
         doc_path  UNINDEXED,
         kind      UNINDEXED,
         body,
         tokenize = 'unicode61 remove_diacritics 2'
       )`,
    );
    writeSchemaMeta(db, 'search', SEARCH_MODE_FTS5);
    return SEARCH_MODE_FTS5;
  } catch {
    writeSchemaMeta(db, 'search', SEARCH_MODE_LIKE);
    return SEARCH_MODE_LIKE;
  }
}

export function readSearchMode(db) {
  const meta = readSchemaMeta(db, 'search');
  if (!tableExists(db, SEARCH_TABLE)) return SEARCH_MODE_LIKE;
  return meta === SEARCH_MODE_LIKE ? SEARCH_MODE_LIKE : SEARCH_MODE_FTS5;
}

export function readSchemaMeta(db, key) {
  if (!tableExists(db, 'schema_meta')) return null;
  const row = db.prepare('SELECT value FROM schema_meta WHERE key = ?').get(key);
  return row ? row.value : null;
}

export function writeSchemaMeta(db, key, value) {
  db.prepare(
    'INSERT INTO schema_meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, String(value));
}

/**
 * sha256 over `type|name|sql` for every DDL row, excluding SQLite internals,
 * the search index, and `schema_meta` (its content is capability state, not
 * schema state).
 */
export function computeSchemaFingerprint(db) {
  const rows = db
    .prepare(
      `SELECT type, name, sql FROM sqlite_master
       WHERE sql IS NOT NULL
         AND name NOT LIKE 'sqlite_%'
         AND name NOT LIKE '${SEARCH_TABLE}%'
         AND name <> 'schema_meta'
       ORDER BY type, name`,
    )
    .all();
  const digest = crypto.createHash('sha256');
  for (const row of rows) digest.update(`${row.type}|${row.name}|${row.sql}\n`);
  return digest.digest('hex');
}

export function integrityCheck(db) {
  const row = db.prepare('PRAGMA integrity_check').get();
  const value = row ? Object.values(row)[0] : null;
  return value === 'ok';
}

export function sqliteVersion(db) {
  return db.prepare('SELECT sqlite_version() AS version').get()?.version ?? null;
}

const chmodIfSupported = (filePath) => {
  if (process.platform === 'win32') return;
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    /* the file may have vanished between the write and the chmod */
  }
};

export function chmodDatabaseFiles(dbPath) {
  chmodIfSupported(dbPath);
  chmodIfSupported(`${dbPath}-wal`);
  chmodIfSupported(`${dbPath}-shm`);
}

const ensureDatabaseFile = (dbPath) => {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true, mode: 0o700 });
  if (fs.existsSync(dbPath)) return;
  const fd = fs.openSync(dbPath, 'a', 0o600);
  fs.closeSync(fd);
  chmodIfSupported(dbPath);
};

export const isCorruptError = (error) => {
  const message = String(error?.message || '');
  return (
    error?.errcode === 26 ||
    error?.errcode === 11 ||
    /not a database|file is encrypted|malformed database|database disk image is malformed/i.test(message)
  );
};

export const isBusyError = (error) => {
  const message = String(error?.message || '');
  return error?.errcode === 5 || error?.errcode === 6 || /SQLITE_BUSY|database is locked/i.test(message);
};

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

const sleepSync = (ms) => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

/**
 * Open + configure with a bounded retry for the first-creation race. Two
 * processes can both create the file; the loser's WAL switch or migration can
 * return SQLITE_BUSY before the in-connection busy handler applies. Retry for
 * five seconds, matching `busy_timeout`, then surface `E_DB_BUSY`.
 */
const openConfiguredDatabase = (sqlite, dbPath, readOnly, setWal = false) => {
  let lastError = null;
  const deadline = Date.now() + 5000;
  let attempt = 0;
  while (attempt < 50 && Date.now() < deadline) {
    attempt += 1;
    let db;
    try {
      db = new sqlite.DatabaseSync(dbPath, readOnly ? { readOnly: true } : {});
      configureConnection(db, { setWal: setWal && !readOnly });
      return db;
    } catch (error) {
      lastError = error;
      try {
        db?.close();
      } catch {
        /* the open/configure error is the finding */
      }
      if (!isBusyError(error) || Date.now() >= deadline) throw error;
      sleepSync(100);
    }
  }
  throw lastError;
};

/**
 * Move `team.db` and its companions aside. Returns the new base suffix so the
 * caller can report which recovery artifact exists.
 */
export function moveDatabaseAside(dbPath, reason) {
  const suffix = `${reason}-${stamp()}`;
  for (const companion of ['', '-wal', '-shm']) {
    const source = `${dbPath}${companion}`;
    if (!fs.existsSync(source)) continue;
    fs.renameSync(source, `${dbPath}.${suffix}${companion}`);
  }
  return suffix;
}

/**
 * Open, migrate, verify and return a connection handle.
 *
 * `rebuild` always moves the file aside and recreates it. `noRebuild` turns a
 * fingerprint mismatch into `E_SCHEMA_MISMATCH` instead of a rebuild. Read-only
 * opens never migrate or rebuild; they fail with a named schema code.
 */
export function openTeamDb(options = {}) {
  const sqlite = loadSqlite(options.env ?? process.env);
  if (!sqlite) teamDbFail('E_SQLITE_UNAVAILABLE', `node:sqlite is unavailable; requires Node >= ${MIN_NODE}`, 0);

  const teamRoot = path.resolve(
    options.teamRoot || process.env.AI_RULES_TEAM_DB_ROOT || DEFAULT_TEAM_ROOT,
  );
  const dbPath = path.resolve(
    options.dbPath ||
      process.env.AI_RULES_TEAM_DB_PATH ||
      path.join(teamRoot, DB_FILE),
  );
  const readOnly = Boolean(options.readOnly);
  const noRebuild = Boolean(options.noRebuild);
  const forceSearch = options.searchMode ?? null;

  // Verify the code before touching the filesystem: a tampered migration must
  // create nothing, not leave an empty file behind.
  verifyCodeChecksums();

  if (readOnly) {
    if (!fs.existsSync(dbPath)) {
      teamDbFail('E_DB_MISSING', `${dbPath} does not exist; run "team-db.mjs sync" first`, 2);
    }
  }

  const hadDatabase = fs.existsSync(dbPath);
  if (!readOnly && options.rebuild && hadDatabase) moveDatabaseAside(dbPath, 'corrupt');
  let rebuilt = Boolean(!readOnly && options.rebuild && hadDatabase);
  let mismatchCount = 0;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const freshFile = (() => {
      try {
        return fs.statSync(dbPath).size === 0;
      } catch {
        return true;
      }
    })();
    if (!readOnly) ensureDatabaseFile(dbPath);
    let db;
    try {
      db = openConfiguredDatabase(sqlite, dbPath, readOnly, freshFile);
    } catch (error) {
      if (isCorruptError(error) || error?.code === 'EISDIR') {
        // Corruption is never repaired implicitly; `--rebuild` moves the file
        // aside before the open and is the documented recovery command.
        teamDbFail(
          'E_DB_CORRUPT',
          `${dbPath} is not a usable database: ${error.message}; run "team-db.mjs sync --rebuild"`,
          2,
        );
      }
      if (isBusyError(error)) teamDbFail('E_DB_BUSY', `${dbPath}: ${error.message}`, 2);
      teamDbFail('E_DB_OPEN', `${dbPath}: ${error.message}`, 2);
    }

    try {
      verifyCodeChecksums();

      const current = readUserVersion(db);
      if (current > SCHEMA_VERSION) {
        teamDbFail('E_SCHEMA_NEWER', `database schema v${current} is newer than code v${SCHEMA_VERSION}`, 2);
      }
      assertNoDrift(listAppliedMigrations(db), MIGRATIONS);

      if (!readOnly) {
        if (current < SCHEMA_VERSION) applyMigrations(db, MIGRATIONS);
        // FTS5 is created once with the database; re-issuing the virtual-table
        // DDL on every open buys a write lock and can spend the whole busy
        // timeout behind another writer for no state change.
        if (
          forceSearch === SEARCH_MODE_LIKE ||
          !tableExists(db, SEARCH_TABLE) ||
          readSchemaMeta(db, 'search') === null
        ) {
          ensureSearchIndex(db, { searchMode: forceSearch });
        }
      } else if (current < SCHEMA_VERSION) {
        teamDbFail('E_SCHEMA_OUTDATED', `database schema v${current} is older than code v${SCHEMA_VERSION}`, 2);
      }

      const searchMode = readSearchMode(db);
      const fingerprint = computeSchemaFingerprint(db);
      const stored = readSchemaMeta(db, 'fingerprint');
      if (stored && stored !== fingerprint) {
        if (readOnly || noRebuild) {
          teamDbFail(
            'E_SCHEMA_MISMATCH',
            `schema fingerprint ${fingerprint} does not match the stored ${stored}; run "team-db.mjs sync"`,
            2,
          );
        }
        mismatchCount += 1;
        if (mismatchCount > 1) {
          db.close();
          teamDbFail('E_SCHEMA_REBUILD_FAILED', `${dbPath} still mismatches after a rebuild`, 2);
        }
        db.close();
        moveDatabaseAside(dbPath, 'mismatch');
        rebuilt = true;
        continue;
      }

      if (!readOnly) {
        if (!stored) writeSchemaMeta(db, 'fingerprint', fingerprint);
        if (!readSchemaMeta(db, 'sqlite_version')) writeSchemaMeta(db, 'sqlite_version', sqliteVersion(db));
        if (!readSchemaMeta(db, 'created_at')) writeSchemaMeta(db, 'created_at', new Date().toISOString());
        chmodDatabaseFiles(dbPath);
      }

      return {
        sqlite,
        db,
        teamRoot,
        dbPath,
        readOnly,
        rebuilt,
        schemaVersion: current < SCHEMA_VERSION ? SCHEMA_VERSION : current,
        fingerprint,
        searchMode,
      };
    } catch (error) {
      try {
        db.close();
      } catch {
        /* the open error is the finding */
      }
      if (error instanceof TeamDbError) throw error;
      if (isCorruptError(error)) {
        teamDbFail('E_DB_CORRUPT', `${dbPath} is not a usable database: ${error.message}`, 2);
      }
      if (isBusyError(error)) teamDbFail('E_DB_BUSY', `${dbPath}: ${error.message}`, 2);
      throw error;
    }
  }
  teamDbFail('E_SCHEMA_REBUILD_FAILED', `${dbPath} could not be rebuilt`, 2);
  return null;
}

/**
 * `check` reports without writing: it opens read-only and runs the stronger
 * `integrity_check` as well as the schema checks `openTeamDb` already makes.
 */
export function checkTeamDb(options = {}) {
  const handle = openTeamDb({ ...options, readOnly: true });
  try {
    if (!integrityCheck(handle.db)) {
      teamDbFail('E_DB_CORRUPT', `${handle.dbPath} failed PRAGMA integrity_check`, 2);
    }
    return { ...handle };
  } finally {
    handle.db.close();
  }
}

/** One-line human summary shared by the CLI and fixtures. */
export function describeHandle(handle) {
  const parts = [
    `schema v${handle.schemaVersion}`,
    `fingerprint ${handle.fingerprint.slice(0, 12)}`,
    `search ${handle.searchMode}`,
    'integrity ok',
  ];
  if (handle.rebuilt) parts.push('rebuilt=1');
  return `${handle.dbPath}: ok (${parts.join(', ')})`;
}
