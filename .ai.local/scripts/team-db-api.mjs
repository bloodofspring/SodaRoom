/**
 * Read-only HTTP API and dashboard host for the `.ai.local/team` projection.
 *
 * `node:http` only. The surface is loopback-only by default, sends no CORS
 * header, reads files through SQLite rows (never through a request path), and
 * the single non-GET operation re-runs the projector in a child process.
 *
 * Every SQL statement in this module is a static string with bound parameters.
 * The only interpolated fragments are the module-level constants `TASK_FILTER`,
 * `TASK_ORDER` and the `?N` placeholder lists built from a row count — never
 * request data.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_TEAM_ROOT,
  TeamDbError,
  isKillSwitchSet,
  listAppliedMigrations,
  openTeamDb,
  readSchemaMeta,
  readSearchMode,
  readUserVersion,
  computeSchemaFingerprint,
} from './team-db-schema.mjs';
import {
  AGENT_PATTERN,
  API_VERSION,
  EVENT_TYPES,
  INTENT_PATTERN,
  OPENAPI_VERSION,
  PROFILES,
  SLUG_PATTERN,
  SORT_VALUES,
  TASK_STATES,
  serializeOpenApiDocument,
} from './team-db-openapi.mjs';
import { DASHBOARD_CSS, DASHBOARD_HTML, DASHBOARD_JS } from './team-db-dashboard.mjs';

export const DEFAULT_HOST = '127.0.0.1';
export const DEFAULT_PORT = 4178;
export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 200;
export const MAX_OFFSET = 1000000;
export const MAX_DOC_LIMIT = 1048576;
export const DEFAULT_DOC_LIMIT = 262144;
export const MAX_REQUEST_BODY_BYTES = 1024;
export const MAX_EXPORT_BYTES = 5 * 1024 * 1024;
export const SYNC_CHILD_TIMEOUT_MS = 30000;
export const SYNC_CHILD_DEADLINE_MS = 25000;
export const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '::1'];
const CLIENT_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const slugPattern = new RegExp(SLUG_PATTERN);
const agentPattern = new RegExp(AGENT_PATTERN);
const intentPattern = new RegExp(INTENT_PATTERN);
const SORT_VALUE_SET = new Set(SORT_VALUES);
const TASK_STATE_SET = new Set(TASK_STATES);
const PROFILE_SET = new Set(PROFILES);
const EVENT_TYPE_SET = new Set(EVENT_TYPES);
const OUTCOME_VALUES = new Set(['completed', 'blocked', 'changes_requested', 'validation_failed', 'skipped']);
const CODE_STATUS_ROWS = [
  ['E_BAD_REQUEST', 400],
  ['E_FORBIDDEN_HOST', 403],
  ['E_FORBIDDEN_ORIGIN', 403],
  ['E_NOT_FOUND', 404],
  ['E_METHOD_NOT_ALLOWED', 405],
  ['E_VALIDATION', 422],
  ['E_PAYLOAD_TOO_LARGE', 413],
  ['E_DOC_NOT_FOUND', 404],
  ['E_DOC_BINARY', 410],
  ['E_DOC_CONTENT_OMITTED', 409],
  ['E_RANGE', 416],
  ['E_DISABLED', 503],
  ['E_DB_MISSING', 503],
  ['E_DB_CORRUPT', 503],
  ['E_SCHEMA_MISMATCH', 503],
  ['E_SCHEMA_OUTDATED', 503],
  ['E_SCHEMA_NEWER', 503],
  ['E_BUSY', 503],
  ['E_INTERNAL', 500],
];
const CODE_STATUS = new Map(CODE_STATUS_ROWS);

export class ApiError extends Error {
  constructor(code, status, message, details) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const fail = (code, status, message, details) => {
  throw new ApiError(code, status, message, details);
};

/* --------------------------------- filtering -------------------------------- */

const TASK_FILTER = `
  (?1 = 1 OR t.absent_at IS NULL)
  AND (json_array_length(?2) = 0 OR t.state IN (SELECT value FROM json_each(?2)))
  AND (?3 = '' OR EXISTS (SELECT 1 FROM attempts a WHERE a.task_slug = t.slug AND a.agent = ?3))
  AND (?4 = '' OR t.intent = ?4)
  AND (?5 = '' OR t.profile = ?5)
  AND (?6 = '' OR t.updated_at >= ?6)
  AND (?7 = '' OR t.updated_at <= ?7)
  AND (?8 = 0 OR t.slug IN (SELECT value FROM json_each(?9)))`;

const TASK_ORDER = `
  ORDER BY
    CASE ?10 WHEN 'slug' THEN t.slug END ASC NULLS LAST,
    CASE ?10 WHEN '-slug' THEN t.slug END DESC NULLS LAST,
    CASE ?10 WHEN 'updatedAt' THEN t.updated_at END ASC NULLS LAST,
    CASE ?10 WHEN '-updatedAt' THEN t.updated_at END DESC NULLS LAST,
    CASE ?10 WHEN 'startAt' THEN t.start_at END ASC NULLS LAST,
    CASE ?10 WHEN '-startAt' THEN t.start_at END DESC NULLS LAST,
    t.slug ASC`;

const ATTEMPT_ORDER = `
  ORDER BY
    CASE ?4 WHEN 'desc' THEN a.started_at END DESC NULLS LAST,
    CASE ?4 WHEN 'asc' THEN a.started_at END ASC NULLS LAST,
    a.step_index ASC,
    a.attempt_no ASC`;

const EVENT_ORDER = `
  ORDER BY
    CASE ?5 WHEN 'desc' THEN e.at END DESC NULLS LAST,
    CASE ?5 WHEN 'asc' THEN e.at END ASC NULLS LAST,
    e.seq ASC`;

const SQL = {
  listTasks: `SELECT
      t.slug, t.title, t.intent, t.profile, t.spec_mode, t.state, t.phase,
      t.pipeline_index, t.current_agent, t.awaiting_human_gate, t.updated_at,
      t.start_at, t.end_at, t.projected_at, t.last_seen_at, t.absent_at,
      t.content_hash, t.file_count, t.document_bytes, t.parse_error_count,
      (SELECT count(*) FROM attempts a WHERE a.task_slug = t.slug) AS attempt_count,
      (SELECT count(*) FROM artifacts r WHERE r.task_slug = t.slug) AS artifact_count,
      (SELECT count(*) FROM gates g WHERE g.task_slug = t.slug AND g.ended_at IS NULL) AS open_gates,
      (SELECT count(*) FROM gates g WHERE g.task_slug = t.slug) AS gate_count,
      (SELECT CASE WHEN json_valid(d.content) THEN json_extract(d.content, '$.task.stack') END
         FROM documents d WHERE d.task_slug = t.slug AND d.path = 'metrics.json') AS stack,
      (SELECT CASE WHEN json_valid(d.content) THEN json_extract(d.content, '$.task.platform') END
         FROM documents d WHERE d.task_slug = t.slug AND d.path = 'metrics.json') AS platform
    FROM tasks t
    WHERE ${TASK_FILTER}${TASK_ORDER}
    LIMIT ?11 OFFSET ?12`,
  countTasks: `SELECT count(*) AS total FROM tasks t WHERE ${TASK_FILTER}`,
  getTask: `SELECT
      t.slug, t.title, t.intent, t.profile, t.spec_mode, t.state, t.phase,
      t.pipeline_index, t.current_agent, t.awaiting_human_gate, t.updated_at,
      t.start_at, t.end_at, t.projected_at, t.last_seen_at, t.absent_at,
      t.content_hash, t.file_count, t.document_bytes, t.parse_error_count,
      t.routing_summary, t.routing_json, t.metrics_run_id,
      (SELECT count(*) FROM attempts a WHERE a.task_slug = t.slug) AS attempt_count,
      (SELECT count(*) FROM artifacts r WHERE r.task_slug = t.slug) AS artifact_count,
      (SELECT count(*) FROM gates g WHERE g.task_slug = t.slug AND g.ended_at IS NULL) AS open_gates,
      (SELECT count(*) FROM gates g WHERE g.task_slug = t.slug) AS gate_count,
      (SELECT count(*) FROM events e WHERE e.task_slug = t.slug) AS event_count,
      (SELECT count(*) FROM prompts p WHERE p.task_slug = t.slug) AS prompt_count,
      (SELECT count(*) FROM documents d WHERE d.task_slug = t.slug) AS document_count,
      (SELECT CASE WHEN json_valid(d.content) THEN json_extract(d.content, '$.task.stack') END
         FROM documents d WHERE d.task_slug = t.slug AND d.path = 'metrics.json') AS stack,
      (SELECT CASE WHEN json_valid(d.content) THEN json_extract(d.content, '$.task.platform') END
         FROM documents d WHERE d.task_slug = t.slug AND d.path = 'metrics.json') AS platform
    FROM tasks t WHERE t.slug = ?1`,
  listSteps: `SELECT step_index, label, scope, model, skip_if, parallel, depends_on_json, task_ids_json, write_scopes_json
    FROM pipeline_steps WHERE task_slug = ?1 ORDER BY step_index`,
  listStepAgents: `SELECT step_index, agent FROM pipeline_step_agents WHERE task_slug = ?1 ORDER BY step_index, ordinal`,
  countAttempts: `SELECT count(*) AS total FROM attempts a
    WHERE a.task_slug = ?1 AND (?2 = '' OR a.agent = ?2) AND (?3 = '' OR a.outcome = ?3)`,
  listAttempts: `SELECT a.* FROM attempts a
    WHERE a.task_slug = ?1 AND (?2 = '' OR a.agent = ?2) AND (?3 = '' OR a.outcome = ?3)
    ${ATTEMPT_ORDER} LIMIT ?5 OFFSET ?6`,
  countEvents: `SELECT count(*) AS total FROM events e
    WHERE e.task_slug = ?1
      AND (json_array_length(?2) = 0 OR e.type IN (SELECT value FROM json_each(?2)))
      AND (?3 = '' OR e.at >= ?3) AND (?4 = '' OR e.at <= ?4)`,
  listEvents: `SELECT e.* FROM events e
    WHERE e.task_slug = ?1
      AND (json_array_length(?2) = 0 OR e.type IN (SELECT value FROM json_each(?2)))
      AND (?3 = '' OR e.at >= ?3) AND (?4 = '' OR e.at <= ?4)
    ${EVENT_ORDER} LIMIT ?6 OFFSET ?7`,
  listArtifacts: `SELECT * FROM artifacts WHERE task_slug = ?1 ORDER BY artifact_id`,
  listArtifactPaths: `SELECT artifact_id, kind, path FROM artifact_paths WHERE task_slug = ?1 ORDER BY artifact_id, kind, ordinal`,
  countGates: 'SELECT count(*) AS total FROM gates WHERE task_slug = ?1',
  listGates: `SELECT start_event_id, started_at, ended_at, duration_ms FROM gates
    WHERE task_slug = ?1 ORDER BY started_at ASC, start_event_id ASC`,
  countDocuments: `SELECT count(*) AS total FROM documents
    WHERE task_slug = ?1 AND (?2 = 0 OR path LIKE ?3 ESCAPE '\\')`,
  listDocuments: `SELECT path, sha256, bytes, media_type, is_text, content_omitted, parse_error, projected_at
    FROM documents WHERE task_slug = ?1 AND (?2 = 0 OR path LIKE ?3 ESCAPE '\\')
    ORDER BY path ASC LIMIT ?4 OFFSET ?5`,
  getDocument: `SELECT path, sha256, bytes, media_type, is_text, content, content_omitted, parse_error, projected_at
    FROM documents WHERE task_slug = ?1 AND path = ?2`,
  countTimeline: `SELECT
      (SELECT count(*) FROM attempts WHERE task_slug = ?1)
    + (SELECT count(*) FROM gates WHERE task_slug = ?1)
    + (SELECT count(*) FROM events WHERE task_slug = ?1) AS total`,
  listTimeline: `WITH items AS (
      SELECT started_at AS at, 'attempt' AS kind, COALESCE(agent, '') AS agent, attempt_id AS reference,
             COALESCE(outcome, '') AS outcome, COALESCE(step_label, '') AS title, COALESCE(role, '') AS detail
        FROM attempts WHERE task_slug = ?1
      UNION ALL
      SELECT started_at AS at, 'gate' AS kind, '' AS agent, start_event_id AS reference,
             '' AS outcome, 'Human gate' AS title, COALESCE(ended_at, '') AS detail
        FROM gates WHERE task_slug = ?1
      UNION ALL
      SELECT at, 'event' AS kind, COALESCE(agent, '') AS agent, event_id AS reference,
             COALESCE(outcome, '') AS outcome, type AS title, COALESCE(step_label, '') AS detail
        FROM events WHERE task_slug = ?1
    )
    SELECT * FROM items ORDER BY at ASC NULLS LAST LIMIT ?2 OFFSET ?3`,
  listPrompts: `SELECT seq, source, command, captured_at, language, content, sha256, bytes
    FROM prompts WHERE task_slug = ?1 ORDER BY seq ASC`,
  eventCounts: `SELECT type, count(*) AS count FROM events WHERE task_slug = ?1 GROUP BY type ORDER BY type`,
  attemptsByAgent: `SELECT agent, count(*) AS attempts, COALESCE(SUM(duration_ms), 0) AS duration
    FROM attempts WHERE task_slug = ?1 GROUP BY agent ORDER BY duration DESC, agent ASC`,
  attemptsByStep: `SELECT step_index, count(*) AS attempts, COALESCE(SUM(duration_ms), 0) AS duration
    FROM attempts WHERE task_slug = ?1 GROUP BY step_index ORDER BY step_index ASC`,
  statsTaskTotals: `SELECT
      count(*) AS total,
      COALESCE(SUM(CASE WHEN t.absent_at IS NULL THEN 1 ELSE 0 END), 0) AS active,
      COALESCE(SUM(CASE WHEN t.absent_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS absent
    FROM tasks t WHERE ${TASK_FILTER}`,
  statsByState: `SELECT t.state AS key, count(*) AS count FROM tasks t
    WHERE ${TASK_FILTER} AND t.state IS NOT NULL GROUP BY t.state ORDER BY t.state`,
  statsByIntent: `SELECT t.intent AS key, count(*) AS count FROM tasks t
    WHERE ${TASK_FILTER} AND t.intent IS NOT NULL GROUP BY t.intent ORDER BY t.intent`,
  statsByProfile: `SELECT t.profile AS key, count(*) AS count FROM tasks t
    WHERE ${TASK_FILTER} AND t.profile IS NOT NULL GROUP BY t.profile ORDER BY t.profile`,
  statsAttemptTotals: `SELECT count(*) AS total, COALESCE(SUM(a.duration_ms), 0) AS duration
    FROM attempts a JOIN tasks t ON t.slug = a.task_slug WHERE ${TASK_FILTER}`,
  statsByOutcome: `SELECT a.outcome AS key, count(*) AS count FROM attempts a
    JOIN tasks t ON t.slug = a.task_slug WHERE ${TASK_FILTER} AND a.outcome IS NOT NULL
    GROUP BY a.outcome ORDER BY a.outcome`,
  statsByAgent: `SELECT a.agent AS key, count(*) AS count FROM attempts a
    JOIN tasks t ON t.slug = a.task_slug WHERE ${TASK_FILTER} AND a.agent IS NOT NULL
    GROUP BY a.agent ORDER BY count DESC, a.agent ASC`,
  statsDurationAt: `SELECT a.duration_ms AS duration FROM attempts a
    JOIN tasks t ON t.slug = a.task_slug
    WHERE ${TASK_FILTER} AND a.duration_ms IS NOT NULL
    ORDER BY a.duration_ms ASC LIMIT 1 OFFSET ?10`,
  statsArtifacts: `SELECT count(*) AS total FROM artifacts r JOIN tasks t ON t.slug = r.task_slug WHERE ${TASK_FILTER}`,
  statsArtifactsByStatus: `SELECT r.status AS key, count(*) AS count FROM artifacts r
    JOIN tasks t ON t.slug = r.task_slug WHERE ${TASK_FILTER} AND r.status IS NOT NULL
    GROUP BY r.status ORDER BY r.status`,
  statsEventsByType: `SELECT e.type AS key, count(*) AS count FROM events e
    JOIN tasks t ON t.slug = e.task_slug WHERE ${TASK_FILTER} GROUP BY e.type ORDER BY count DESC, e.type ASC`,
  countSyncRuns: 'SELECT count(*) AS total FROM sync_runs',
  listSyncRuns: `SELECT run_id, mode, started_at, finished_at, inserted, updated, unchanged, failed, absent, pruned, rebuilt, exit_code, error
    FROM sync_runs ORDER BY started_at DESC, run_id DESC LIMIT ?1 OFFSET ?2`,
  maxSyncRun: 'SELECT max(run_id) AS run_id FROM sync_runs',
  healthTotals: 'SELECT count(*) AS total, COALESCE(SUM(CASE WHEN absent_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS absent, max(projected_at) AS projected_at FROM tasks',
  searchFts: `SELECT DISTINCT task_slug AS slug FROM search_fts WHERE search_fts MATCH ?1 LIMIT ?2`,
  searchLike: `SELECT DISTINCT task_slug AS slug FROM documents
      WHERE content LIKE ?1 ESCAPE '\\'
    UNION
    SELECT DISTINCT task_slug AS slug FROM prompts
      WHERE content LIKE ?1 ESCAPE '\\'
    UNION
    SELECT DISTINCT slug FROM tasks
      WHERE slug LIKE ?1 ESCAPE '\\' OR title LIKE ?1 ESCAPE '\\'
    LIMIT ?2`,
};

/* ------------------------------- validation -------------------------------- */

const parseInteger = (value, name, { min, max, fallback }) => {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) fail('E_VALIDATION', 422, `${name} must be an integer between ${min} and ${max}`, { parameter: name });
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    fail('E_VALIDATION', 422, `${name} must be an integer between ${min} and ${max}`, { parameter: name });
  }
  return parsed;
};

const parseBoolean = (value, name, fallback) => {
  if (value === null) return fallback;
  if (value !== 'true' && value !== 'false') fail('E_VALIDATION', 422, `${name} must be true or false`, { parameter: name });
  return value === 'true';
};

const parseEnum = (value, name, allowed, fallback) => {
  if (value === null) return fallback;
  if (!allowed.has(value)) {
    fail('E_VALIDATION', 422, `${name} must be one of ${[...allowed].join(', ')}`, { parameter: name });
  }
  return value;
};

const parsePattern = (value, name, pattern, maxLength) => {
  if (value === null) return '';
  if (value.length > maxLength || !pattern.test(value)) fail('E_VALIDATION', 422, `${name} has an invalid shape`, { parameter: name });
  return value;
};

const parseCsv = (value, name, allowed) => {
  if (value === null || value.trim() === '') return [];
  const values = [...new Set(value.split(',').map((entry) => entry.trim()).filter(Boolean))];
  for (const entry of values) {
    if (!allowed.has(entry)) fail('E_VALIDATION', 422, `${name} has an unknown value "${entry}"`, { parameter: name });
  }
  return values;
};

const parseInstant = (value, name) => {
  if (value === null || value === '') return '';
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) fail('E_VALIDATION', 422, `${name} must be an ISO 8601 timestamp`, { parameter: name });
  return new Date(parsed).toISOString();
};

const parseQuery = (value, name) => {
  if (value === null) return '';
  if (value.length > 200) fail('E_VALIDATION', 422, `${name} must be at most 200 characters`, { parameter: name });
  return value;
};

const parseSlug = (value) => {
  if (typeof value !== 'string' || !slugPattern.test(value)) fail('E_BAD_REQUEST', 400, 'slug must match ^[a-z0-9]+(?:-[a-z0-9]+)*$');
  return value;
};

const parseDocumentPath = (value) => {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512) {
    fail('E_BAD_REQUEST', 400, 'path must be a task-relative document path of 1..512 characters');
  }
  if (value.includes('\0') || value.includes('\\') || path.posix.isAbsolute(value) || /^[a-zA-Z]:/.test(value)) {
    fail('E_BAD_REQUEST', 400, 'path must be relative and must not contain a backslash or NUL');
  }
  if (value.split('/').some((segment) => segment === '..')) {
    fail('E_BAD_REQUEST', 400, 'path must not contain a parent-directory segment');
  }
  // A single decode is the contract: a double-encoded payload stays a literal
  // filename and cannot reach a filesystem path (there is no fs call at all).
  if (/%2e|%2f|%5c/i.test(value)) fail('E_BAD_REQUEST', 400, 'path must be decoded once');
  return value;
};

/* -------------------------------- projections ------------------------------ */

const escapeLike = (value) => value.replace(/[\\%_]/g, '\\$&');
// A punctuation-only token (`'`, `--`) becomes an empty FTS phrase, and an
// empty phrase matches every row. Drop tokens without a letter or a digit so a
// payload cannot widen the result set.
const ftsTokens = (query) => query.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token));
const toFtsQuery = (query) =>
  ftsTokens(query)
    .map((token) => `"${token.replace(/"/g, '""')}"`)
    .join(' AND ');

const searchSlugs = (db, query) => {
  if (!query || ftsTokens(query).length === 0) return [];
  const mode = readSearchMode(db);
  if (mode === 'fts5') {
    try {
      const rows = db.prepare(SQL.searchFts).all(toFtsQuery(query), MAX_OFFSET);
      if (rows.length > 0) return rows.map((row) => row.slug);
    } catch {
      /* an FTS syntax edge falls back to LIKE instead of failing the query */
    }
  }
  return db.prepare(SQL.searchLike).all(`%${escapeLike(query)}%`, MAX_OFFSET).map((row) => row.slug);
};

const taskFilters = (db, query, includeAbsentDefault = false) => {
  const includeAbsent = parseBoolean(query.get('includeAbsent'), 'includeAbsent', includeAbsentDefault);
  const states = parseCsv(query.get('status'), 'status', TASK_STATE_SET);
  const agent = parsePattern(query.get('agent'), 'agent', agentPattern, 64);
  const intent = parsePattern(query.get('intent'), 'intent', intentPattern, 32);
  const profile = parseEnum(query.get('profile'), 'profile', PROFILE_SET, '');
  const from = parseInstant(query.get('from'), 'from');
  const to = parseInstant(query.get('to'), 'to');
  if (from && to && from > to) fail('E_VALIDATION', 422, 'from must not be later than to', { parameter: 'from' });
  const q = parseQuery(query.get('q'), 'q');
  // An active search with no matches is an empty result set, not "no filter".
  const searchActive = q === '' ? 0 : 1;
  const slugs = searchActive === 1 ? searchSlugs(db, q) : [];
  return {
    includeAbsent,
    params: [includeAbsent ? 1 : 0, JSON.stringify(states), agent, intent, profile, from, to, searchActive, JSON.stringify(slugs)],
  };
};

const taskRow = (row) => {
  const start = row.start_at ? Date.parse(row.start_at) : null;
  const end = row.end_at ? Date.parse(row.end_at) : null;
  const durationMs = start !== null && end !== null && !Number.isNaN(start) && !Number.isNaN(end) ? Math.max(0, end - start) : null;
  return {
    slug: row.slug,
    title: row.title ?? null,
    intent: row.intent ?? null,
    profile: row.profile ?? null,
    specMode: row.spec_mode ?? null,
    state: row.state ?? null,
    phase: row.phase ?? null,
    pipelineIndex: row.pipeline_index ?? null,
    currentAgent: row.current_agent ?? null,
    awaitingHumanGate: row.awaiting_human_gate === 1,
    stack: row.stack ?? null,
    platform: row.platform ?? null,
    updatedAt: row.updated_at ?? null,
    startAt: row.start_at ?? null,
    endAt: row.end_at ?? null,
    durationMs,
    attempts: row.attempt_count ?? 0,
    artifacts: row.artifact_count ?? 0,
    files: row.file_count ?? 0,
    documentBytes: row.document_bytes ?? 0,
    parseErrors: row.parse_error_count ?? 0,
    gateState: (row.open_gates ?? 0) > 0 ? 'awaiting' : (row.gate_count ?? 0) > 0 ? 'closed' : 'none',
    projectedAt: row.projected_at,
    lastSeenAt: row.last_seen_at,
    absentAt: row.absent_at ?? null,
    contentHash: row.content_hash,
  };
};

const page = (items, total, limit, offset) => ({
  items,
  total,
  limit,
  offset,
  nextOffset: offset + items.length < total ? offset + items.length : null,
});

const getTaskRow = (db, slug) => {
  const row = db.prepare(SQL.getTask).get(slug);
  if (!row) fail('E_NOT_FOUND', 404, `no task "${slug}" in the projection`);
  return row;
};

const requireTask = (db, slug) => {
  const row = db.prepare('SELECT slug FROM tasks WHERE slug = ?1').get(slug);
  if (!row) fail('E_NOT_FOUND', 404, `no task "${slug}" in the projection`);
};

const listTasks = (db, query) => {
  const limit = parseInteger(query.get('limit'), 'limit', { min: 1, max: MAX_LIMIT, fallback: DEFAULT_LIMIT });
  const offset = parseInteger(query.get('offset'), 'offset', { min: 0, max: MAX_OFFSET, fallback: 0 });
  const sort = parseEnum(query.get('sort'), 'sort', SORT_VALUE_SET, '-updatedAt');
  const { params } = taskFilters(db, query);
  const rows = db.prepare(SQL.listTasks).all(...params, sort, limit, offset);
  const total = Number(db.prepare(SQL.countTasks).get(...params).total);
  return page(rows.map(taskRow), total, limit, offset);
};

const getTaskDetail = (db, slug) => {
  const row = getTaskRow(db, slug);
  let decision = {};
  if (row.routing_json) {
    try {
      decision = JSON.parse(row.routing_json) ?? {};
    } catch {
      decision = {};
    }
  }
  return {
    task: taskRow(row),
    routing: { summary: row.routing_summary ?? null, decision },
    counts: {
      events: row.event_count ?? 0,
      attempts: row.attempt_count ?? 0,
      gates: row.gate_count ?? 0,
      prompts: row.prompt_count ?? 0,
      documents: row.document_count ?? 0,
    },
    hasPrompt: (row.prompt_count ?? 0) > 0,
  };
};

const stepState = (index, row, { currentIndex, state }) => {
  if (state === 'completed') return 'completed';
  if (currentIndex === null || currentIndex === undefined) return 'pending';
  if (index < currentIndex) return 'completed';
  if (index === currentIndex) return 'in_progress';
  return 'pending';
};

const getPipeline = (db, slug) => {
  const task = getTaskRow(db, slug);
  const steps = db.prepare(SQL.listSteps).all(slug);
  const agents = db.prepare(SQL.listStepAgents).all(slug);
  const byStep = new Map();
  for (const entry of agents) {
    if (!byStep.has(entry.step_index)) byStep.set(entry.step_index, []);
    byStep.get(entry.step_index).push(entry.agent);
  }
  const currentIndex = task.pipeline_index ?? null;
  return {
    slug,
    steps: steps.map((step) => ({
      index: step.step_index,
      label: step.label ?? null,
      agents: byStep.get(step.step_index) ?? [],
      scope: step.scope ?? null,
      model: step.model ?? null,
      skipIf: step.skip_if ?? null,
      parallel: step.parallel === 1,
      dependsOn: JSON.parse(step.depends_on_json ?? '[]'),
      taskIds: JSON.parse(step.task_ids_json ?? '[]'),
      writeScopes: JSON.parse(step.write_scopes_json ?? '[]'),
      state: stepState(step.step_index, step, { currentIndex, state: task.state }),
    })),
  };
};

const attemptRow = (row) => ({
  attemptId: row.attempt_id,
  agent: row.agent ?? null,
  role: row.role ?? null,
  stepIndex: row.step_index ?? null,
  stepLabel: row.step_label ?? null,
  attempt: row.attempt_no ?? null,
  startedAt: row.started_at ?? null,
  finishedAt: row.finished_at ?? null,
  durationMs: row.duration_ms ?? null,
  outcome: row.outcome ?? null,
  source: row.source ?? null,
  attributionConfidence: row.attribution_confidence ?? null,
  current: row.is_current === 1,
});

const listAttempts = (db, slug, query) => {
  requireTask(db, slug);
  const limit = parseInteger(query.get('limit'), 'limit', { min: 1, max: MAX_LIMIT, fallback: DEFAULT_LIMIT });
  const offset = parseInteger(query.get('offset'), 'offset', { min: 0, max: MAX_OFFSET, fallback: 0 });
  const agent = parsePattern(query.get('agent'), 'agent', agentPattern, 64);
  const outcome = parseEnum(query.get('outcome'), 'outcome', OUTCOME_VALUES, '');
  const order = parseEnum(query.get('order'), 'order', new Set(['asc', 'desc']), 'asc');
  const total = Number(db.prepare(SQL.countAttempts).get(slug, agent, outcome).total);
  const rows = db.prepare(SQL.listAttempts).all(slug, agent, outcome, order, limit, offset);
  return page(rows.map(attemptRow), total, limit, offset);
};

const eventRow = (row) => {
  let payload = {};
  try {
    payload = JSON.parse(row.payload_json) ?? {};
  } catch {
    payload = {};
  }
  return {
    eventId: row.event_id,
    seq: row.seq,
    type: row.type,
    at: row.at ?? null,
    attemptId: row.attempt_id ?? null,
    stepIndex: row.step_index ?? null,
    stepLabel: row.step_label ?? null,
    agent: row.agent ?? null,
    role: row.role ?? null,
    attempt: row.attempt_no ?? null,
    outcome: row.outcome ?? null,
    waveId: row.wave_id ?? null,
    parallelGroupId: row.parallel_group_id ?? null,
    durationMs: row.duration_ms ?? null,
    source: row.source ?? null,
    attributionConfidence: row.attribution_confidence ?? null,
    payload,
  };
};

const listEvents = (db, slug, query) => {
  requireTask(db, slug);
  const limit = parseInteger(query.get('limit'), 'limit', { min: 1, max: MAX_LIMIT, fallback: DEFAULT_LIMIT });
  const offset = parseInteger(query.get('offset'), 'offset', { min: 0, max: MAX_OFFSET, fallback: 0 });
  const types = parseCsv(query.get('type'), 'type', EVENT_TYPE_SET);
  const from = parseInstant(query.get('from'), 'from');
  const to = parseInstant(query.get('to'), 'to');
  if (from && to && from > to) fail('E_VALIDATION', 422, 'from must not be later than to', { parameter: 'from' });
  const order = parseEnum(query.get('order'), 'order', new Set(['asc', 'desc']), 'asc');
  const total = Number(db.prepare(SQL.countEvents).get(slug, JSON.stringify(types), from, to).total);
  const rows = db.prepare(SQL.listEvents).all(slug, JSON.stringify(types), from, to, order, limit, offset);
  return page(rows.map(eventRow), total, limit, offset);
};

const getTimeline = (db, slug, query) => {
  requireTask(db, slug);
  const limit = parseInteger(query.get('limit'), 'limit', { min: 1, max: MAX_LIMIT, fallback: DEFAULT_LIMIT });
  const offset = parseInteger(query.get('offset'), 'offset', { min: 0, max: MAX_OFFSET, fallback: 0 });
  const total = Number(db.prepare(SQL.countTimeline).get(slug).total);
  const rows = db.prepare(SQL.listTimeline).all(slug, limit, offset);
  const items = rows.map((row) => ({
    at: row.at ?? null,
    kind: row.kind,
    title: row.title ?? null,
    agent: row.agent === '' ? null : row.agent,
    attemptId: row.kind === 'attempt' ? row.reference : null,
    outcome: row.outcome === '' ? null : row.outcome,
    detail: row.detail === '' ? null : row.detail,
  }));
  return page(items, total, limit, offset);
};

const listArtifacts = (db, slug) => {
  requireTask(db, slug);
  const rows = db.prepare(SQL.listArtifacts).all(slug);
  const paths = db.prepare(SQL.listArtifactPaths).all(slug);
  const byArtifact = new Map();
  for (const entry of paths) {
    if (!byArtifact.has(entry.artifact_id)) byArtifact.set(entry.artifact_id, { authoritative: [], evidence: [] });
    byArtifact.get(entry.artifact_id)[entry.kind === 'authoritative' ? 'authoritative' : 'evidence'].push(entry.path);
  }
  const items = rows.map((row) => {
    const own = byArtifact.get(row.artifact_id) ?? { authoritative: [], evidence: [] };
    return {
      id: row.artifact_id,
      producer: row.producer ?? null,
      status: row.status ?? null,
      outcome: row.outcome ?? null,
      summary: row.summary ?? null,
      receiptAttemptId: row.receipt_attempt_id ?? null,
      timestamps: {
        createdAt: row.created_at ?? null,
        updatedAt: row.updated_at ?? null,
        completedAt: row.completed_at ?? null,
      },
      acceptanceCriteriaIds: JSON.parse(row.ac_ids_json ?? '[]'),
      taskIds: JSON.parse(row.task_ids_json ?? '[]'),
      paths: own,
    };
  });
  return { items, total: items.length };
};

const listGates = (db, slug) => {
  requireTask(db, slug);
  const rows = db.prepare(SQL.listGates).all(slug);
  const items = rows.map((row) => ({
    startEventId: row.start_event_id,
    startedAt: row.started_at ?? null,
    endedAt: row.ended_at ?? null,
    durationMs: row.duration_ms ?? null,
    derived: true,
  }));
  return { items, total: items.length };
};

const getPrompts = (db, slug) => {
  requireTask(db, slug);
  const rows = db.prepare(SQL.listPrompts).all(slug);
  const entries = rows.map((row) => ({
    kind: row.seq === 0 ? 'prompt' : 'log',
    seq: row.seq,
    source: row.source ?? null,
    command: row.command ?? null,
    capturedAt: row.captured_at ?? null,
    language: row.language ?? null,
    content: row.content,
    sha256: row.sha256,
    bytes: row.bytes,
  }));
  return { prompt: entries.find((entry) => entry.seq === 0) ?? null, log: entries.filter((entry) => entry.seq > 0) };
};

const getMetrics = (db, slug) => {
  const task = getTaskRow(db, slug);
  const counts = {};
  for (const row of db.prepare(SQL.eventCounts).all(slug)) counts[row.type] = Number(row.count);
  const byAgent = db.prepare(SQL.attemptsByAgent).all(slug).map((row) => ({
    agent: row.agent ?? null,
    attempts: Number(row.attempts),
    durationMs: Number(row.duration),
  }));
  const byStep = db.prepare(SQL.attemptsByStep).all(slug).map((row) => ({
    stepIndex: row.step_index ?? null,
    attempts: Number(row.attempts),
    durationMs: Number(row.duration),
  }));
  return {
    runId: task.metrics_run_id ?? null,
    eventCounts: counts,
    totalAttemptDurationMs: byAgent.reduce((sum, entry) => sum + entry.durationMs, 0),
    byAgent,
    byStep,
  };
};

const documentSummary = (row) => ({
  path: row.path,
  sha256: row.sha256 ?? null,
  bytes: row.bytes ?? null,
  mediaType: row.media_type,
  isText: row.is_text === 1,
  contentOmitted: row.content_omitted ?? null,
  parseError: row.parse_error ?? null,
  projectedAt: row.projected_at,
});

const listDocuments = (db, slug, query) => {
  requireTask(db, slug);
  const limit = parseInteger(query.get('limit'), 'limit', { min: 1, max: MAX_LIMIT, fallback: DEFAULT_LIMIT });
  const offset = parseInteger(query.get('offset'), 'offset', { min: 0, max: MAX_OFFSET, fallback: 0 });
  const q = parseQuery(query.get('q'), 'q');
  const hasQuery = q === '' ? 0 : 1;
  const pattern = `%${escapeLike(q)}%`;
  const total = Number(db.prepare(SQL.countDocuments).get(slug, hasQuery, pattern).total);
  const rows = db.prepare(SQL.listDocuments).all(slug, hasQuery, pattern, limit, offset);
  return page(rows.map(documentSummary), total, limit, offset);
};

/**
 * Slice a text document by UTF-8 bytes. A boundary that lands inside a
 * multi-byte character moves inward, so the response is always valid UTF-8.
 */
const sliceUtf8 = (content, offset, limit) => {
  const buffer = Buffer.from(content, 'utf8');
  const totalBytes = buffer.length;
  if (offset > totalBytes) fail('E_RANGE', 416, `offset ${offset} is past the end of a ${totalBytes}-byte document`, { parameter: 'offset' });
  let start = offset;
  while (start < totalBytes && start > 0 && (buffer[start] & 0xc0) === 0x80) start += 1;
  let end = Math.min(totalBytes, start + limit);
  while (end > start && end < totalBytes && (buffer[end] & 0xc0) === 0x80) end -= 1;
  return {
    content: buffer.subarray(start, end).toString('utf8'),
    offset,
    limit,
    totalBytes,
    truncated: end < totalBytes,
  };
};

const getDocument = (db, slug, query) => {
  requireTask(db, slug);
  const documentPath = parseDocumentPath(query.get('path'));
  const offset = parseInteger(query.get('offset'), 'offset', { min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 0 });
  const limit = parseInteger(query.get('limit'), 'limit', { min: 1, max: MAX_DOC_LIMIT, fallback: DEFAULT_DOC_LIMIT });
  const row = db.prepare(SQL.getDocument).get(slug, documentPath);
  if (!row) fail('E_DOC_NOT_FOUND', 404, `no document "${documentPath}" for task "${slug}"`);
  if (row.is_text !== 1) fail('E_DOC_BINARY', 410, `document "${documentPath}" is binary`, { path: documentPath });
  if (row.content_omitted || row.content === null) {
    fail('E_DOC_CONTENT_OMITTED', 409, `document "${documentPath}" content is omitted (${row.content_omitted ?? 'unavailable'})`, {
      path: documentPath,
      reason: row.content_omitted ?? 'unavailable',
    });
  }
  const chunk = sliceUtf8(row.content, offset, limit);
  return {
    path: row.path,
    sha256: row.sha256 ?? null,
    bytes: row.bytes ?? null,
    mediaType: row.media_type,
    offset: chunk.offset,
    limit: chunk.limit,
    totalBytes: chunk.totalBytes,
    truncated: chunk.truncated,
    content: chunk.content,
  };
};

const exportTask = (db, slug, query) => {
  const includeAbsent = parseBoolean(query.get('includeAbsent'), 'includeAbsent', false);
  const detail = getTaskDetail(db, slug);
  if (!includeAbsent && detail.task.absentAt) {
    fail('E_NOT_FOUND', 404, `task "${slug}" is absent; pass includeAbsent=true to export it`);
  }
  const pipeline = getPipeline(db, slug);
  // The bundle is complete: the list endpoints' 200-row page bound does not
  // truncate an export.
  const attempts = db.prepare('SELECT * FROM attempts WHERE task_slug = ?1 ORDER BY step_index ASC, attempt_no ASC').all(slug).map(attemptRow);
  const events = db.prepare('SELECT * FROM events WHERE task_slug = ?1 ORDER BY seq ASC').all(slug).map(eventRow);
  const gates = listGates(db, slug);
  const artifacts = listArtifacts(db, slug);
  const prompts = getPrompts(db, slug);
  const metrics = getMetrics(db, slug);
  const documents = db
    .prepare('SELECT path, sha256, bytes, media_type, is_text, content_omitted, parse_error, projected_at FROM documents WHERE task_slug = ?1 ORDER BY path ASC')
    .all(slug)
    .map(documentSummary);
  const totalBytes = documents.reduce((sum, entry) => sum + (entry.bytes ?? 0), 0);
  const documentsIncluded = totalBytes <= MAX_EXPORT_BYTES;
  const documentContents = {};
  if (documentsIncluded) {
    const statement = db.prepare(SQL.getDocument);
    for (const entry of documents) {
      const row = statement.get(slug, entry.path);
      if (row && row.is_text === 1 && row.content !== null) documentContents[entry.path] = row.content;
    }
  }
  return {
    exportedAt: new Date().toISOString(),
    apiVersion: API_VERSION,
    detail,
    pipeline,
    attempts,
    events,
    gates: gates.items,
    artifacts: artifacts.items,
    prompts,
    metrics,
    documents,
    documentContents,
    documentsIncluded,
  };
};

const countMap = (rows) => {
  const map = {};
  for (const row of rows) map[row.key] = Number(row.count);
  return map;
};

const percentile = (db, params, total, fraction) => {
  if (total === 0) return 0;
  const index = Math.min(total - 1, Math.floor((total - 1) * fraction));
  const row = db.prepare(SQL.statsDurationAt).get(...params, index);
  return row ? Number(row.duration) : 0;
};

const getStats = (db, query) => {
  const { params } = taskFilters(db, query);
  // `total` spans the whole matching set so `active + absent === total`; the
  // distributions and the attempt aggregates honour `includeAbsent`.
  const allParams = [1, ...params.slice(1)];
  const totals = db.prepare(SQL.statsTaskTotals).get(...allParams);
  const attempts = db.prepare(SQL.statsAttemptTotals).get(...params);
  const attemptTotal = Number(attempts.total);
  return {
    tasks: {
      total: Number(totals.total),
      active: Number(totals.active),
      absent: Number(totals.absent),
      byState: countMap(db.prepare(SQL.statsByState).all(...params)),
      byIntent: countMap(db.prepare(SQL.statsByIntent).all(...params)),
      byProfile: countMap(db.prepare(SQL.statsByProfile).all(...params)),
    },
    attempts: {
      total: attemptTotal,
      byOutcome: countMap(db.prepare(SQL.statsByOutcome).all(...params)),
      byAgent: countMap(db.prepare(SQL.statsByAgent).all(...params)),
    },
    durations: {
      totalAttemptMs: Number(attempts.duration),
      p50Ms: percentile(db, params, attemptTotal, 0.5),
      p95Ms: percentile(db, params, attemptTotal, 0.95),
    },
    artifacts: {
      total: Number(db.prepare(SQL.statsArtifacts).get(...params).total),
      byStatus: countMap(db.prepare(SQL.statsArtifactsByStatus).all(...params)),
    },
    events: { byType: countMap(db.prepare(SQL.statsEventsByType).all(...params)) },
  };
};

const listSyncRuns = (db, query) => {
  const limit = parseInteger(query.get('limit'), 'limit', { min: 1, max: MAX_LIMIT, fallback: DEFAULT_LIMIT });
  const offset = parseInteger(query.get('offset'), 'offset', { min: 0, max: MAX_OFFSET, fallback: 0 });
  const total = Number(db.prepare(SQL.countSyncRuns).get().total);
  const rows = db.prepare(SQL.listSyncRuns).all(limit, offset);
  const items = rows.map((row) => ({
    runId: Number(row.run_id),
    mode: row.mode,
    startedAt: row.started_at,
    finishedAt: row.finished_at ?? null,
    inserted: Number(row.inserted),
    updated: Number(row.updated),
    unchanged: Number(row.unchanged),
    failed: Number(row.failed),
    absent: Number(row.absent),
    pruned: Number(row.pruned),
    rebuilt: row.rebuilt === 1,
    exitCode: row.exit_code === null ? null : Number(row.exit_code),
    error: row.error ?? null,
  }));
  return page(items, total, limit, offset);
};

const getHealth = (handle, settings) => {
  const connection = handle.db;
  const totals = connection.prepare(SQL.healthTotals).get();
  const stored = readSchemaMeta(connection, 'fingerprint');
  return {
    status: 'ok',
    db: {
      file: path.basename(settings.dbPath),
      present: true,
      schemaVersion: readUserVersion(connection),
      fingerprintOk: Boolean(stored) && stored === computeSchemaFingerprint(connection),
      search: readSearchMode(connection),
    },
    tasks: { total: Number(totals.total), absent: Number(totals.absent) },
    projectedAt: totals.projected_at ?? null,
  };
};

const getMeta = (handle) => {
  const connection = handle.db;
  return {
    apiVersion: API_VERSION,
    openapiVersion: OPENAPI_VERSION,
    schemaVersion: readUserVersion(connection),
    migrations: listAppliedMigrations(connection).map((row) => ({
      version: Number(row.version),
      name: row.name,
      checksum: row.checksum,
      appliedAt: row.applied_at ?? null,
    })),
    features: {
      fts5: readSearchMode(connection) === 'fts5',
      search: readSearchMode(connection),
      nodeSqlite: 'ok',
    },
    generatedAt: new Date().toISOString(),
  };
};

/* --------------------------------- rescan ---------------------------------- */

const syncSettings = (settings) => ({
  teamRoot: settings.teamRoot,
  dbPath: settings.dbPath,
});

const runSyncChild = (db, settings) => {
  if (isKillSwitchSet()) fail('E_DISABLED', 503, 'the projection is disabled by AI_RULES_TEAM_DB_DISABLE');
  const script = path.join(moduleDirectory, 'team-db.mjs');
  if (!fs.existsSync(script)) fail('E_DB_MISSING', 503, 'team-db.mjs is not installed next to the server');
  const child = spawnSync(
    process.execPath,
    [script, 'sync', '--json', '--quiet', '--deadline-ms', String(SYNC_CHILD_DEADLINE_MS), '--root', settings.teamRoot],
    { cwd: settings.cwd, env: { ...process.env, AI_RULES_TEAM_DB_PATH: settings.dbPath }, encoding: 'utf8', timeout: SYNC_CHILD_TIMEOUT_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  if (child.error && child.error.code === 'ETIMEDOUT') fail('E_BUSY', 503, 'the rescan exceeded 30 s and was killed');
  if (child.error) fail('E_INTERNAL', 500, 'the rescan child could not start');
  let parsed = null;
  try {
    parsed = JSON.parse(String(child.stdout || '').trim());
  } catch {
    parsed = null;
  }
  if (!parsed) {
    // One `path: reason` line, never prompt content, so an operator can act.
    const detail = String(child.stderr || '')
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.length > 0);
    fail('E_INTERNAL', 500, `the rescan exited ${child.status} without a parseable result${detail ? ` (${detail.slice(0, 300)})` : ''}`);
  }
  const connection = db();
  const row = connection.prepare(SQL.maxSyncRun).get();
  const runId = row && row.run_id !== null ? Number(row.run_id) : null;
  return {
    runId,
    mode: parsed.mode,
    startedAt: parsed.startedAt ?? null,
    finishedAt: new Date().toISOString(),
    inserted: Number(parsed.inserted ?? 0),
    updated: Number(parsed.updated ?? 0),
    unchanged: Number(parsed.unchanged ?? 0),
    failed: Number(parsed.failed ?? 0),
    absent: Number(parsed.absent ?? 0),
    pruned: Number(parsed.pruned ?? 0),
    rebuilt: parsed.rebuilt === 1 || parsed.rebuilt === true,
    exitCode: Number(parsed.exitCode ?? 0),
  };
};

/* --------------------------------- routing -------------------------------- */

const route = (method, routePath, operationId, handler) => ({
  method,
  path: routePath,
  operationId,
  handler,
  pattern: new RegExp(
    `^${routePath
      .split('/')
      .map((segment) => (segment.startsWith('{') ? '([^/]+)' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      .join('/')}$`,
  ),
  paramNames: routePath
    .split('/')
    .filter((segment) => segment.startsWith('{'))
    .map((segment) => segment.slice(1, -1)),
});

const handleDashboard = () => ({ type: 'text/html; charset=utf-8', body: DASHBOARD_HTML, cache: 'no-store' });
const handleCss = () => ({ type: 'text/css; charset=utf-8', body: DASHBOARD_CSS, cache: 'no-cache' });
const handleJs = () => ({ type: 'text/javascript; charset=utf-8', body: DASHBOARD_JS, cache: 'no-cache' });
const handleOpenApi = () => ({ type: 'application/json; charset=utf-8', body: serializeOpenApiDocument(), cache: 'no-cache' });
const handleHealth = (context) => ({ json: getHealth(context.handle(), context.settings) });
const handleMeta = (context) => ({ json: getMeta(context.handle()) });

const taskRoute = (operationId, run) =>
  route('GET', `/api/v1/tasks/{slug}/${run.path}`, operationId, (context) => ({
    json: run.handler(context.db(), context.params.slug, context.query),
  }));

export const ROUTES = [
  route('GET', '/', 'getDashboard', handleDashboard),
  route('GET', '/assets/app.css', 'getDashboardCss', handleCss),
  route('GET', '/assets/app.js', 'getDashboardJs', handleJs),
  route('GET', '/openapi.json', 'getOpenApiDocument', handleOpenApi),
  route('GET', '/health', 'getHealth', handleHealth),
  route('GET', '/api/v1/meta', 'getMeta', handleMeta),
  route('GET', '/api/v1/tasks', 'listTasks', (context) => ({ json: listTasks(context.db(), context.query) })),
  route('GET', '/api/v1/tasks/{slug}', 'getTask', (context) => ({
    json: getTaskDetail(context.db(), context.params.slug),
  })),
  taskRoute('getTaskPipeline', { path: 'pipeline', handler: getPipeline }),
  taskRoute('listTaskAttempts', { path: 'attempts', handler: listAttempts }),
  taskRoute('listTaskEvents', { path: 'events', handler: listEvents }),
  taskRoute('getTaskTimeline', { path: 'timeline', handler: getTimeline }),
  taskRoute('listTaskArtifacts', { path: 'artifacts', handler: (db, slug) => listArtifacts(db, slug) }),
  taskRoute('getTaskPrompts', { path: 'prompts', handler: (db, slug) => getPrompts(db, slug) }),
  taskRoute('getTaskMetrics', { path: 'metrics', handler: (db, slug) => getMetrics(db, slug) }),
  taskRoute('listTaskGates', { path: 'gates', handler: (db, slug) => listGates(db, slug) }),
  taskRoute('listTaskDocuments', { path: 'documents', handler: listDocuments }),
  taskRoute('getTaskDocument', { path: 'document', handler: getDocument }),
  taskRoute('exportTask', { path: 'export', handler: exportTask }),
  route('GET', '/api/v1/stats', 'getStats', (context) => ({ json: getStats(context.db(), context.query) })),
  route('GET', '/api/v1/sync-runs', 'listSyncRuns', (context) => ({ json: listSyncRuns(context.db(), context.query) })),
  route('POST', '/api/v1/sync', 'triggerSync', (context) => ({ json: runSyncChild(context.db, context.settings) })),
];

/** The documented `METHOD path` pairs, for the contract gate's route parity. */
export const ROUTE_TABLE = ROUTES.map((entry) => ({ method: entry.method, path: entry.path, operationId: entry.operationId }));

/* ---------------------------------- server -------------------------------- */

const normalizeSettings = (options = {}) => {
  const teamRoot = path.resolve(options.teamRoot ?? process.env.AI_RULES_TEAM_DB_ROOT ?? DEFAULT_TEAM_ROOT);
  const dbPath = path.resolve(options.dbPath ?? process.env.AI_RULES_TEAM_DB_PATH ?? path.join(teamRoot, 'team.db'));
  return {
    host: options.host ?? DEFAULT_HOST,
    port: options.port ?? DEFAULT_PORT,
    teamRoot,
    dbPath,
    cwd: options.cwd ?? process.cwd(),
    allowRemote: Boolean(options.allowRemote),
    services: options.services ?? {},
    boundPort: options.port ?? DEFAULT_PORT,
  };
};

const isLoopbackHost = (host) => LOOPBACK_HOSTS.includes(host);

const hostLabel = (host) => (host.includes(':') ? `[${host}]` : host);

const allowedHosts = (settings) => {
  const port = settings.boundPort ?? settings.port;
  const hosts = new Set(LOOPBACK_HOSTS.map((host) => `${hostLabel(host)}:${port}`.toLowerCase()));
  if (settings.allowRemote && !isLoopbackHost(settings.host)) hosts.add(`${hostLabel(settings.host)}:${port}`.toLowerCase());
  return hosts;
};

const allowedOrigins = (settings) => {
  const port = settings.boundPort ?? settings.port;
  const origins = new Set(LOOPBACK_HOSTS.map((host) => `http://${hostLabel(host)}:${port}`.toLowerCase()));
  if (settings.allowRemote && !isLoopbackHost(settings.host)) origins.add(`http://${hostLabel(settings.host)}:${port}`.toLowerCase());
  return origins;
};

const guardRequest = (req, settings) => {
  const host = typeof req.headers.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
  if (!host || !allowedHosts(settings).has(host)) {
    fail('E_FORBIDDEN_HOST', 403, 'Host is not the loopback listener');
  }
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim().toLowerCase() : '';
  if (origin && !allowedOrigins(settings).has(origin)) {
    fail('E_FORBIDDEN_ORIGIN', 403, 'Origin is not the loopback listener');
  }
};

const readBody = (req, limit) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let overflow = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        overflow = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (overflow) {
        reject(new ApiError('E_PAYLOAD_TOO_LARGE', 413, `request body exceeds ${limit} bytes`));
        return;
      }
      resolve(Buffer.concat(chunks));
    });
    req.on('error', () => reject(new ApiError('E_BAD_REQUEST', 400, 'the request body could not be read')));
  });

const send = (req, res, status, headers, body) => {
  const payload = typeof body === 'string' ? Buffer.from(body, 'utf8') : body;
  res.writeHead(status, {
    ...CLIENT_HEADERS,
    ...headers,
    'Content-Length': payload ? String(payload.length) : '0',
  });
  if (req.method === 'HEAD' || status === 204) {
    res.end();
    return;
  }
  res.end(payload);
};

const sendJson = (req, res, status, value, extra = {}) =>
  send(req, res, status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }, JSON.stringify(value));

const sendError = (req, res, error) => {
  const code = error instanceof ApiError ? error.code : error instanceof TeamDbError ? mapTeamDbCode(error.code) : 'E_INTERNAL';
  const status = error instanceof ApiError ? error.status : error instanceof TeamDbError ? mapTeamDbCode(error.code, true) : 500;
  const message = error instanceof ApiError || error instanceof TeamDbError ? error.message.split(': ').slice(-1)[0] : 'unexpected server failure';
  const details = error instanceof ApiError && error.details ? { details: error.details } : {};
  sendJson(req, res, status, { error: { code, message, ...details } });
};

const mapTeamDbCode = (code, asStatus = false) => {
  if (code === 'E_DB_BUSY' || code === 'E_DEADLINE') return asStatus ? 503 : 'E_BUSY';
  if (code === 'E_SQLITE_UNAVAILABLE') return asStatus ? 503 : 'E_DB_MISSING';
  if (code === 'E_USAGE') return asStatus ? 500 : 'E_INTERNAL';
  if (CODE_STATUS.has(code)) return asStatus ? CODE_STATUS.get(code) : code;
  return asStatus ? 500 : 'E_INTERNAL';
};

const routeFor = (method, pathname) => ROUTES.find((entry) => entry.method === method && entry.pattern.test(pathname));

const methodsFor = (pathname) => ROUTES.filter((entry) => entry.pattern.test(pathname)).map((entry) => entry.method);

const handle = async (req, res, settings) => {
  try {
    guardRequest(req, settings);
    const url = new URL(req.url ?? '/', `http://${settings.host}:${settings.boundPort}`);
    const pathname = url.pathname;
    const method = req.method ?? 'GET';
    const entry =
      method === 'HEAD'
        ? ROUTES.find((candidate) => candidate.method === 'GET' && candidate.pattern.test(pathname))
        : routeFor(method, pathname);

    if (!entry) {
      const allowed = methodsFor(pathname);
      if (allowed.length > 0) {
        const allow = allowed.includes('GET') ? 'GET, HEAD' : allowed.join(', ');
        sendJson(req, res, 405, { error: { code: 'E_METHOD_NOT_ALLOWED', message: `${method} is not allowed on ${pathname}` } }, { Allow: allow });
        return;
      }
      sendJson(req, res, 404, { error: { code: 'E_NOT_FOUND', message: `no route for ${method} ${pathname}` } });
      return;
    }

    if (entry.method === 'POST') {
      const body = await readBody(req, MAX_REQUEST_BODY_BYTES);
      const text = body.toString('utf8').trim();
      if (text !== '' && text !== '{}') {
        sendJson(req, res, 422, {
          error: { code: 'E_VALIDATION', message: 'the rescan accepts no request body', details: { parameter: 'body' } },
        });
        return;
      }
    }

    const params = {};
    const match = entry.pattern.exec(pathname);
    entry.paramNames.forEach((name, index) => {
      const raw = match ? match[index + 1] : '';
      try {
        params[name] = decodeURIComponent(raw);
      } catch {
        fail('E_BAD_REQUEST', 400, 'path parameter is not valid percent-encoding');
      }
    });
    if (params.slug !== undefined) params.slug = parseSlug(params.slug);

    // The handler opens the connection lazily and the caller closes it, so a
    // static route never touches the database.
    let opened = null;
    const handleOnce = () => {
      if (!opened) {
        opened = settings.services.openDb?.(settings) ?? openTeamDb({ teamRoot: settings.teamRoot, dbPath: settings.dbPath, readOnly: true });
      }
      return opened;
    };
    const dbOnce = () => handleOnce().db;
    try {
      const result = entry.handler({ settings, params, query: url.searchParams, db: dbOnce, handle: handleOnce });
      if (result.json !== undefined) {
        sendJson(req, res, 200, result.json);
        return;
      }
      send(req, res, 200, { 'Content-Type': result.type, 'Cache-Control': result.cache }, result.body);
    } finally {
      if (opened) {
        try {
          opened.close();
        } catch {
          /* a close error after a read is not a request failure */
        }
      }
    }
  } catch (error) {
    sendError(req, res, error);
  }
};

export const createRequestHandler = (settings) => (req, res) => {
  handle(req, res, settings).catch((error) => {
    try {
      sendJson(req, res, 500, { error: { code: 'E_INTERNAL', message: 'unexpected server failure' } });
    } catch {
      /* the response may already be gone */
    }
  });
};

export function makeServer(options = {}) {
  const settings = normalizeSettings(options);
  const server = http.createServer(createRequestHandler(settings));
  server.requestTimeout = 30000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  server.settings = settings;
  return server;
}

export async function startServer(options = {}) {
  const server = makeServer(options);
  await new Promise((resolve, reject) => {
    const onError = (error) => {
      server.removeListener('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(server.settings.port, server.settings.host);
  });
  const address = server.address();
  if (address && typeof address === 'object') {
    server.settings.boundPort = address.port;
    server.settings.boundHost = address.address;
  }
  const url = `http://${hostLabel(server.settings.boundHost ?? server.settings.host)}:${server.settings.boundPort}`;
  return {
    server,
    url,
    host: server.settings.boundHost ?? server.settings.host,
    port: server.settings.boundPort,
    settings: server.settings,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
      }),
  };
}

/** One-line summary for the CLI. */
export const describeServer = (info) => `team-db: serving ${info.url} (dashboard /, openapi /openapi.json)`;
