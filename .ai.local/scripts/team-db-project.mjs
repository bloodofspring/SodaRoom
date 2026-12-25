/**
 * Parsers and projector for the `.ai.local/team` SQLite projection.
 *
 * Files are authoritative. One task directory is one transaction: parse the
 * known artifacts, upsert every normalized row by its natural key, store every
 * regular file as a raw document, and rebuild the task's search rows. A
 * malformed input is recorded and the rest of the tree still projects; a
 * database-level failure aborts the run.
 *
 * Nothing here writes a lifecycle file. `status.json` and `metrics.json` are
 * read-only inputs.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import {
  SEARCH_MODE_FTS5,
  TeamDbError,
  chmodDatabaseFiles,
  integrityCheck,
  isBusyError,
  isCorruptError,
  openTeamDb,
  readSearchMode,
  teamDbFail,
} from './team-db-schema.mjs';

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_RAW_BYTES = 32 * 1024 * 1024;
export const RETENTION_DAYS = 90;
export const SYNC_RUN_RETENTION = 200;
export const DEFAULT_SLUG_DEADLINE_MS = 4500;

const HASH_CHUNK = 64 * 1024;
const MAX_KNOWN_BYTES = 8 * 1024 * 1024;
const SKIP_FILE = /(?:^|\/)(?:\.manifest\.lock|[^/]*\.lock|[^/]*\.tmp)$/;
const SKIP_DIR = new Set(['node_modules', '.git']);

const KNOWN_FILES = {
  status: 'status.json',
  pipeline: 'pipeline.json',
  metrics: 'metrics.json',
  manifest: 'artifact-manifest.json',
  prompt: 'prompt.md',
  promptLog: 'prompt-log.md',
  goal: 'goal.md',
  brief: 'brief.md',
  outcome: 'outcome.md',
  reviewLedger: 'review-ledger.md',
  memlog: '.memlog.md',
};

export const EVENT_TYPES = new Set([
  'task_started',
  'attempt_started',
  'attempt_finished',
  'retry_scheduled',
  'attempt_skipped',
  'human_gate_started',
  'human_gate_ended',
  'pipeline_parse_error',
  'task_completed',
  'parallel_wave_started',
  'step_joined',
  'parallel_attribution_repair',
  'parallel_conflict_deferred',
]);

const TEXT_EXTENSIONS = new Set([
  '.md',
  '.mdc',
  '.json',
  '.jsonl',
  '.txt',
  '.text',
  '.yml',
  '.yaml',
  '.toml',
  '.mjs',
  '.cjs',
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.css',
  '.html',
  '.htm',
  '.xml',
  '.csv',
  '.log',
  '.sh',
  '.sql',
  '.patch',
  '.diff',
  '',
]);

const MEDIA_TYPES = {
  '.md': 'text/markdown',
  '.mdc': 'text/markdown',
  '.json': 'application/json',
  '.jsonl': 'application/x-ndjson',
  '.txt': 'text/plain',
  '.text': 'text/plain',
  '.yml': 'text/yaml',
  '.yaml': 'text/yaml',
  '.toml': 'text/plain',
  '.mjs': 'text/javascript',
  '.cjs': 'text/javascript',
  '.js': 'text/javascript',
  '.ts': 'text/plain',
  '.tsx': 'text/plain',
  '.jsx': 'text/plain',
  '.css': 'text/css',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.xml': 'application/xml',
  '.csv': 'text/csv',
  '.log': 'text/plain',
  '.sh': 'text/x-shellscript',
  '.sql': 'text/plain',
  '.patch': 'text/plain',
  '.diff': 'text/plain',
};

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

/**
 * Canonical JSON: sorted keys at every depth, arrays preserved, `undefined`
 * dropped, non-finite numbers rejected. Re-projection of equal input is
 * byte-identical even when the source key order differs.
 */
export function canonicalJson(value) {
  const walk = (node) => {
    if (node === null || typeof node !== 'object') {
      if (typeof node === 'number' && !Number.isFinite(node)) {
        throw new Error('canonical JSON cannot represent a non-finite number');
      }
      return node;
    }
    if (Array.isArray(node)) return node.map(walk);
    const sorted = {};
    for (const key of Object.keys(node).sort()) {
      if (node[key] === undefined) continue;
      sorted[key] = walk(node[key]);
    }
    return sorted;
  };
  const serialized = JSON.stringify(walk(value));
  return serialized === undefined ? 'null' : serialized;
}

const isoTimestamp = (value) => {
  if (typeof value !== 'string' || value.trim() === '') return null;
  return Number.isNaN(Date.parse(value)) ? null : value;
};

const integerOrNull = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : null;
};

const positiveDurationOrNull = (value) => {
  const number = integerOrNull(value);
  return number === null || number < 0 ? null : number;
};

const booleanFlag = (value) => (value === true || value === 1 || value === 'true' ? 1 : 0);

const firstHeading = (text) => {
  if (typeof text !== 'string') return null;
  const match = /^#\s+(.+)$/m.exec(text);
  return match ? match[1].trim() : null;
};

const readTextFile = (filePath) => {
  const stats = fs.statSync(filePath);
  if (stats.size > MAX_KNOWN_BYTES) {
    throw new Error(`file is ${stats.size} bytes, above the ${MAX_KNOWN_BYTES}-byte parse bound`);
  }
  return fs.readFileSync(filePath, 'utf8');
};

/* --------------------------------- parsers -------------------------------- */

export function parseStatusJson(text) {
  const value = JSON.parse(text);
  if (!isRecord(value)) throw new Error('top level must be an object');
  return value;
}

export function parsePipelineJson(text) {
  const value = JSON.parse(text);
  if (!isRecord(value)) throw new Error('top level must be an object');
  if (value.steps !== undefined && !Array.isArray(value.steps)) throw new Error('"steps" must be an array');
  return value;
}

export function parseMetricsJson(text) {
  const value = JSON.parse(text);
  if (!isRecord(value)) throw new Error('top level must be an object');
  if (!Array.isArray(value.events)) throw new Error('"events" must be an array');
  return value;
}

export function parseArtifactManifestJson(text) {
  const value = JSON.parse(text);
  if (!isRecord(value)) throw new Error('top level must be an object');
  if (!Array.isArray(value.artifacts)) throw new Error('"artifacts" must be an array');
  return value;
}

const FENCE_RE = /```(?:text|markdown|md)?\r?\n([\s\S]*?)\r?\n```/;

const parsePromptMeta = (text) => {
  const meta = {};
  for (const line of text.split('\n')) {
    const match = /^(?:-\s*)?([A-Za-z][\w-]*):\s*(.*)$/.exec(line.trim());
    if (!match) continue;
    if (!(match[1] in meta)) meta[match[1]] = match[2].trim();
  }
  return meta;
};

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const PROMPT_HEADING_RE = /^#\s+(?:Original prompt|Prompt)\s*\r?\n+/i;

/**
 * Canonical `prompt.md` carries one fenced block. Files written before that
 * shape (24 of this repository's 66) are a frontmatter block and/or a heading
 * followed by plain text; those are valid legacy prompts, not parse failures.
 * An opened fence without a closing fence is still an error.
 */
export function parsePromptMarkdown(text) {
  const match = FENCE_RE.exec(text);
  const meta = parsePromptMeta(text);
  if (match) return { content: match[1], meta, error: null };
  if (/^```/m.test(text)) {
    return { content: text, meta, error: 'unterminated prompt code fence; stored the whole file' };
  }
  let body = text;
  const frontmatter = FRONTMATTER_RE.exec(body);
  if (frontmatter) {
    Object.assign(meta, parsePromptMeta(frontmatter[1]));
    body = body.slice(frontmatter[0].length);
  }
  const heading = PROMPT_HEADING_RE.exec(body);
  if (heading) body = body.slice(heading[0].length);
  return { content: body.trim(), meta, error: null };
}

export function parsePromptLogMarkdown(text) {
  // `## <n>` is a section only outside a fenced block: a prompt may itself
  // contain a Markdown heading.
  const sections = [];
  let inFence = false;
  let current = null;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const heading = !inFence ? /^##\s+(\d+)\s*$/.exec(line) : null;
    if (heading) {
      current = { label: Number(heading[1]), lines: [line] };
      sections.push(current);
      continue;
    }
    if (current) current.lines.push(line);
  }
  const entries = [];
  const errors = [];
  const seen = new Set();
  sections.forEach((section) => {
    const body = section.lines.join('\n');
    const fence = FENCE_RE.exec(body);
    if (!fence) {
      errors.push(`entry ${section.label} has no fenced text block`);
      return;
    }
    const meta = parsePromptMeta(body.slice(0, fence.index));
    const seq = integerOrNull(meta.seq) ?? section.label;
    if (seen.has(seq)) {
      errors.push(`entry ${section.label} duplicates seq ${seq}`);
      return;
    }
    seen.add(seq);
    entries.push({
      seq,
      source: meta.source ?? null,
      command: meta.command ?? null,
      capturedAt: isoTimestamp(meta.capturedAt),
      language: meta.language ?? null,
      content: fence[1],
    });
  });
  return { entries, errors };
}

export function parseOutcomeMarkdown(text) {
  const goalAchieved = /^\*\*goalAchieved:\*\*\s*(.+)$/m.exec(text);
  const value = /^\*\*value:\*\*\s*(.+)$/m.exec(text);
  const counts = {};
  const countsSection = /^##\s+Review counts\s*$/m.exec(text);
  if (countsSection) {
    const tail = text.slice(countsSection.index + countsSection[0].length);
    for (const line of tail.split('\n')) {
      const item = /^-\s*([A-Za-z]+):\s*(\d+)\s*$/.exec(line.trim());
      if (item) counts[item[1]] = Number(item[2]);
      if (/^##\s+/.test(line)) break;
    }
  }
  return {
    goalAchieved: goalAchieved ? goalAchieved[1].trim() : null,
    value: value ? value[1].trim() : null,
    reviewTotal: counts.total ?? null,
    reviewFair: counts.fair ?? null,
    reviewRejected: counts.rejected ?? null,
    reviewOpen: counts.open ?? null,
    reviewRework: counts.rework ?? null,
  };
}

const splitTableRow = (line) => {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let current = '';
  for (let index = 0; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (char === '\\' && trimmed[index + 1] === '|') {
      current += '|';
      index += 1;
      continue;
    }
    if (char === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
};

const LEDGER_COLUMN_ALIASES = {
  id: ['id', 'seq'],
  at: ['at', 'date'],
  source: ['source', 'origin'],
  summary: ['summary', 'finding'],
  fair: ['fair'],
  disposition: ['disposition', 'status'],
  evidence: ['evidence'],
  signature: ['signature'],
};

const normalizeLedgerHeader = (cell) => cell.toLowerCase().replace(/[^a-z]/g, '');

const ledgerHeaderMap = (line) => {
  if (!line.startsWith('|')) return null;
  const cells = splitTableRow(line);
  const map = {};
  for (const [column, aliases] of Object.entries(LEDGER_COLUMN_ALIASES)) {
    const index = cells.findIndex((cell) => aliases.includes(normalizeLedgerHeader(cell)));
    if (index !== -1) map[column] = index;
  }
  if (map.summary === undefined) return null;
  if (map.id === undefined && map.disposition === undefined) return null;
  return { map, width: cells.length };
};

const normalizeLedgerId = (value, fallback) => {
  const text = (value ?? '').trim();
  if (/^RL-\d+$/.test(text)) return text;
  if (/^\d+$/.test(text)) return `RL-${text}`;
  return text || `RL-${fallback}`;
};

const normalizeLedgerFair = (value) => {
  const text = (value ?? '').trim().toLowerCase();
  if (text === 'no' || text === 'rejected') return 'no';
  return text || 'yes';
};

const normalizeLedgerDisposition = (value) => {
  const text = (value ?? '').trim().toLowerCase();
  if (!text) return 'open';
  if (text === 'fixed' || text.startsWith('resolved')) return 'fixed';
  if (text === 'rejected') return 'rejected';
  if (text.startsWith('open') || text === 'recorded' || text === 'accepted') return 'open';
  return text;
};

/**
 * The canonical ledger is the fixed eight-column table from
 * `agent-artifact-contracts.md`. Older task ledgers use six-column aliases
 * (`seq`/`date`/`origin`/`finding`, `Date`/`Source`/`Finding`/`Fair`) and the
 * MCP roll-up uses sectioned `ID`/`Severity`/`Finding`/`Status` tables.
 * Parse every table in the file, map the aliases, and keep the canonical row
 * shape so the projection does not silently drop a task's review history.
 */
export function parseReviewLedgerMarkdown(text) {
  const lines = text.split('\n');
  const rows = [];
  const errors = [];
  let section = null;
  let rowIndex = 0;
  let headerFound = false;
  let index = 0;
  while (index < lines.length) {
    const line = lines[index].trim();
    if (/^##\s+/.test(line)) {
      section = line.replace(/^##\s+/, '').trim() || null;
      index += 1;
      continue;
    }
    const header = line.startsWith('|') ? ledgerHeaderMap(line) : null;
    if (!header) {
      index += 1;
      continue;
    }
    const { map, width } = header;
    headerFound = true;
    index += 1;
    for (; index < lines.length; index += 1) {
      const rowLine = lines[index].trim();
      if (rowLine === '' || !rowLine.startsWith('|')) break;
      if (/^\|[\s:|-]+\|$/.test(rowLine)) continue;
      const cells = splitTableRow(rowLine);
      if (cells.length < width) {
        errors.push(`row ${index + 1} has ${cells.length} cells, expected ${width}`);
        continue;
      }
      const summaryIndex = map.summary;
      const trailing = width - summaryIndex - 1;
      const compact =
        cells.length > width
          ? [
              ...cells.slice(0, summaryIndex),
              cells.slice(summaryIndex, cells.length - trailing).join(' | '),
              ...cells.slice(cells.length - trailing),
            ]
          : cells;
      const cell = (column) => (map[column] === undefined ? null : compact[map[column]] ?? null);
      const summary = (cell('summary') ?? '').trim();
      if (!summary) {
        errors.push(`row ${index + 1} has no summary`);
        continue;
      }
      rowIndex += 1;
      rows.push({
        id: normalizeLedgerId(cell('id'), rowIndex),
        at: isoTimestamp(cell('at')),
        source: cell('source') || section,
        summary,
        fair: normalizeLedgerFair(cell('fair')),
        disposition: normalizeLedgerDisposition(cell('disposition')),
        evidence: cell('evidence') || null,
        signature: cell('signature') || null,
      });
    }
  }
  if (!headerFound) {
    return { rows: [], error: 'no ledger table header' };
  }
  return { rows, error: null, errors };
}

/* ------------------------------- projection ------------------------------- */

export function listTaskDirectories(teamRoot) {
  const tasksDir = path.join(teamRoot, 'tasks');
  if (!fs.existsSync(tasksDir)) return [];
  return fs
    .readdirSync(tasksDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && SLUG_RE.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

const hashFile = (absolute) => {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(absolute, 'r');
  const buffer = Buffer.allocUnsafe(HASH_CHUNK);
  try {
    let read = 0;
    while ((read = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
};

/**
 * Walk one task directory, hashing every regular file. Symlinks, lock files,
 * temp files, and `node_modules` are skipped. Returns per-task metadata only,
 * never the whole tree.
 */
export function walkTaskDirectory(taskDir, deadlineAt = Infinity) {
  const files = [];
  const walk = (directory, prefix) => {
    const entries = fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (Date.now() > deadlineAt) teamDbFail('E_DEADLINE', 'projection deadline expired', 4);
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (SKIP_DIR.has(entry.name)) continue;
        walk(path.join(directory, entry.name), relative);
        continue;
      }
      if (!entry.isFile()) continue;
      if (SKIP_FILE.test(relative)) continue;
      const absolute = path.join(directory, entry.name);
      try {
        const stats = fs.statSync(absolute);
        files.push({ path: relative, absolute, bytes: stats.size, sha256: hashFile(absolute), readError: null });
      } catch (error) {
        files.push({ path: relative, absolute, bytes: null, sha256: null, readError: error.message });
      }
    }
  };
  walk(taskDir, '');
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return files;
}

const taskContentHash = (files) =>
  sha256(files.map((file) => `${file.path}\0${file.sha256 ?? ''}\n`).join(''));

const mediaTypeFor = (relative) => MEDIA_TYPES[path.extname(relative).toLowerCase()] ?? 'application/octet-stream';

const isTextCandidate = (relative, buffer) => {
  if (!TEXT_EXTENSIONS.has(path.extname(relative).toLowerCase())) return false;
  const probe = buffer.subarray(0, Math.min(buffer.length, 8192));
  return !probe.includes(0);
};

const readDocument = (file) => {
  if (file.readError) {
    return {
      content: null,
      contentOmitted: null,
      isText: 0,
      mediaType: mediaTypeFor(file.path),
      parseError: `E_TASK_READ: ${file.readError}`,
    };
  }
  const mediaType = mediaTypeFor(file.path);
  if (file.bytes > MAX_RAW_BYTES) {
    return { content: null, contentOmitted: 'size', isText: 0, mediaType, parseError: null };
  }
  const buffer = fs.readFileSync(file.absolute);
  if (!isTextCandidate(file.path, buffer)) {
    return { content: null, contentOmitted: 'binary', isText: 0, mediaType, parseError: null };
  }
  return { content: buffer.toString('utf8'), contentOmitted: null, isText: 1, mediaType, parseError: null };
};

const readKnown = (taskDir, name) => {
  const absolute = path.join(taskDir, name);
  if (!fs.existsSync(absolute)) return { exists: false, text: null, error: null };
  try {
    return { exists: true, text: readTextFile(absolute), error: null };
  } catch (error) {
    return { exists: true, text: null, error: error.message };
  }
};

const parseKnown = (taskDir, slug) => {
  const result = {
    status: null,
    pipeline: null,
    metrics: null,
    manifest: null,
    prompt: null,
    promptLog: null,
    goal: null,
    brief: null,
    outcome: null,
    reviewLedger: null,
    memlog: null,
    errors: [],
  };
  const record = (key, parse) => {
    const known = readKnown(taskDir, KNOWN_FILES[key]);
    result[`${key}Exists`] = known.exists;
    if (!known.exists) return;
    if (known.error) {
      result.errors.push({ path: `${slug}/${KNOWN_FILES[key]}`, reason: known.error });
      return;
    }
    try {
      result[key] = parse(known.text);
    } catch (error) {
      result.errors.push({ path: `${slug}/${KNOWN_FILES[key]}`, reason: error.message });
    }
  };
  record('status', parseStatusJson);
  record('pipeline', parsePipelineJson);
  record('metrics', parseMetricsJson);
  record('manifest', parseArtifactManifestJson);
  record('goal', (text) => ({ text, title: firstHeading(text) }));
  record('brief', (text) => ({ text, title: firstHeading(text) }));
  record('memlog', (text) => ({ text }));

  // Prompts carry their own soft errors: a missing fence does not discard the text.
  const promptKnown = readKnown(taskDir, KNOWN_FILES.prompt);
  result.promptExists = promptKnown.exists;
  if (promptKnown.exists) {
    if (promptKnown.error) result.errors.push({ path: `${slug}/${KNOWN_FILES.prompt}`, reason: promptKnown.error });
    else {
      result.prompt = parsePromptMarkdown(promptKnown.text);
      if (result.prompt.error) result.errors.push({ path: `${slug}/${KNOWN_FILES.prompt}`, reason: result.prompt.error });
    }
  }
  const logKnown = readKnown(taskDir, KNOWN_FILES.promptLog);
  result.promptLogExists = logKnown.exists;
  if (logKnown.exists) {
    if (logKnown.error) result.errors.push({ path: `${slug}/${KNOWN_FILES.promptLog}`, reason: logKnown.error });
    else {
      result.promptLog = parsePromptLogMarkdown(logKnown.text);
      for (const message of result.promptLog.errors) {
        result.errors.push({ path: `${slug}/${KNOWN_FILES.promptLog}`, reason: message });
      }
    }
  }
  const outcomeKnown = readKnown(taskDir, KNOWN_FILES.outcome);
  result.outcomeExists = outcomeKnown.exists;
  if (outcomeKnown.exists) {
    if (outcomeKnown.error) result.errors.push({ path: `${slug}/${KNOWN_FILES.outcome}`, reason: outcomeKnown.error });
    else {
      try {
        result.outcome = { ...parseOutcomeMarkdown(outcomeKnown.text), body: outcomeKnown.text };
      } catch (error) {
        result.errors.push({ path: `${slug}/${KNOWN_FILES.outcome}`, reason: error.message });
      }
    }
  }
  const ledgerKnown = readKnown(taskDir, KNOWN_FILES.reviewLedger);
  result.reviewLedgerExists = ledgerKnown.exists;
  if (ledgerKnown.exists) {
    if (ledgerKnown.error) result.errors.push({ path: `${slug}/${KNOWN_FILES.reviewLedger}`, reason: ledgerKnown.error });
    else {
      const ledger = parseReviewLedgerMarkdown(ledgerKnown.text);
      if (ledger.error) result.errors.push({ path: `${slug}/${KNOWN_FILES.reviewLedger}`, reason: ledger.error });
      for (const message of ledger.errors ?? []) {
        result.errors.push({ path: `${slug}/${KNOWN_FILES.reviewLedger}`, reason: message });
      }
      result.reviewLedger = ledger;
    }
  }
  return result;
};

const normalizeEvent = (event, index, slug) => {
  if (!isRecord(event)) {
    return {
      eventId: `${slug}:event:${index}`,
      seq: index,
      type: 'unknown',
      at: null,
      payloadJson: canonicalJson(event ?? null),
      malformed: 'event is not an object',
    };
  }
  const type = typeof event.type === 'string' && event.type !== '' ? event.type : 'unknown';
  return {
    eventId: typeof event.eventId === 'string' && event.eventId !== '' ? event.eventId : `${slug}:event:${index}`,
    seq: index,
    type,
    at: isoTimestamp(event.at),
    attemptId: typeof event.attemptId === 'string' ? event.attemptId : null,
    stepIndex: integerOrNull(event.stepIndex),
    stepLabel: typeof event.stepLabel === 'string' ? event.stepLabel : null,
    agent: typeof event.agent === 'string' ? event.agent : null,
    role: typeof event.role === 'string' ? event.role : null,
    attemptNo: integerOrNull(event.attempt),
    outcome: typeof event.outcome === 'string' ? event.outcome : null,
    gateStartedEventId: typeof event.gateStartedEventId === 'string' ? event.gateStartedEventId : null,
    waveId: typeof event.waveId === 'string' ? event.waveId : null,
    parallelGroupId: typeof event.parallelGroupId === 'string' ? event.parallelGroupId : null,
    durationMs: positiveDurationOrNull(event.durationMs),
    source: typeof event.source === 'string' ? event.source : null,
    attributionConfidence:
      typeof event.attributionConfidence === 'string' ? event.attributionConfidence : null,
    payloadJson: canonicalJson(event),
    known: EVENT_TYPES.has(type),
    malformed: null,
  };
};

const attemptSuffix = (attemptId) => {
  const match = /:attempt-(\d+)$/.exec(attemptId || '');
  return match ? Number(match[1]) : null;
};

export function deriveAttempts(events, status) {
  const attempts = new Map();
  const ensure = (attemptId) => {
    if (!attempts.has(attemptId)) {
      attempts.set(attemptId, {
        attemptId,
        stepIndex: null,
        stepLabel: null,
        agent: null,
        role: null,
        attemptNo: attemptSuffix(attemptId),
        waveId: null,
        parallelGroupId: null,
        startedAt: null,
        finishedAt: null,
        durationMs: null,
        outcome: null,
        source: 'metrics',
        attributionConfidence: null,
        isCurrent: 0,
      });
    }
    return attempts.get(attemptId);
  };
  for (const event of events) {
    if (!event.attemptId) continue;
    const row = ensure(event.attemptId);
    row.stepIndex = event.stepIndex ?? row.stepIndex;
    row.stepLabel = event.stepLabel ?? row.stepLabel;
    row.agent = event.agent ?? row.agent;
    row.role = event.role ?? row.role;
    row.attemptNo = event.attemptNo ?? row.attemptNo;
    row.waveId = event.waveId ?? row.waveId;
    row.parallelGroupId = event.parallelGroupId ?? row.parallelGroupId;
    row.source = event.source ?? row.source;
    row.attributionConfidence = event.attributionConfidence ?? row.attributionConfidence;
    if (event.type === 'attempt_started') {
      row.startedAt = event.at ?? row.startedAt;
    } else if (event.type === 'attempt_finished') {
      row.finishedAt = event.at ?? row.finishedAt;
      row.durationMs = event.durationMs ?? row.durationMs;
      row.outcome = event.outcome ?? row.outcome;
    } else if (event.type === 'attempt_skipped') {
      row.outcome = 'skipped';
    }
  }
  const active = isRecord(status?.activeAttempts) ? status.activeAttempts : {};
  for (const [attemptId, value] of Object.entries(active)) {
    const row = ensure(attemptId);
    row.isCurrent = 1;
    if (!isRecord(value)) continue;
    row.stepIndex = integerOrNull(value.stepIndex) ?? row.stepIndex;
    row.agent = typeof value.agent === 'string' ? value.agent : row.agent;
    row.attemptNo = integerOrNull(value.attempt) ?? row.attemptNo;
    row.waveId = typeof value.waveId === 'string' ? value.waveId : row.waveId;
    row.parallelGroupId = typeof value.parallelGroupId === 'string' ? value.parallelGroupId : row.parallelGroupId;
    row.startedAt = isoTimestamp(value.startedAt) ?? row.startedAt;
    row.source = row.startedAt && !row.finishedAt ? 'status' : row.source;
  }
  return [...attempts.values()];
}

export function deriveGates(events) {
  const gates = new Map();
  for (const event of events) {
    if (event.type === 'human_gate_started') {
      gates.set(event.eventId, {
        startEventId: event.eventId,
        startedAt: event.at,
        endEventId: null,
        endedAt: null,
        durationMs: null,
      });
    }
  }
  for (const event of events) {
    if (event.type !== 'human_gate_ended') continue;
    const gate = event.gateStartedEventId ? gates.get(event.gateStartedEventId) : null;
    if (!gate) continue;
    gate.endEventId = event.eventId;
    gate.endedAt = event.at;
    if (gate.startedAt && gate.endedAt) {
      const duration = Date.parse(gate.endedAt) - Date.parse(gate.startedAt);
      gate.durationMs = Number.isFinite(duration) && duration >= 0 ? duration : null;
    }
  }
  return [...gates.values()];
}

const deriveTaskTimes = (events) => {
  let startAt = null;
  let endAt = null;
  for (const event of events) {
    if (event.type === 'task_started' && event.at && !startAt) startAt = event.at;
    if (event.type === 'task_completed' && event.at) endAt = event.at;
  }
  return { startAt, endAt };
};

const pipelineAgents = (step) => {
  if (Array.isArray(step.agent)) return step.agent.filter((agent) => typeof agent === 'string' && agent !== '');
  return typeof step.agent === 'string' && step.agent !== '' ? [step.agent] : [];
};

const normalizePipeline = (pipeline) => {
  const steps = Array.isArray(pipeline.steps) ? pipeline.steps : [];
  return {
    values: {
      intent: typeof pipeline.intent === 'string' ? pipeline.intent : null,
      profile: typeof pipeline.profile === 'string' ? pipeline.profile : null,
      specMode: typeof pipeline.specMode === 'string' ? pipeline.specMode : null,
      complexity:
        typeof pipeline.routingDecision?.complexity === 'string' ? pipeline.routingDecision.complexity : null,
      routingSummary: typeof pipeline.summary === 'string' ? pipeline.summary : null,
      routingJson: isRecord(pipeline.routingDecision) ? canonicalJson(pipeline.routingDecision) : null,
      contextBudget: typeof pipeline.contextBudget === 'string' ? pipeline.contextBudget : null,
      planRevision:
        pipeline.planRevision === undefined || pipeline.planRevision === null
          ? null
          : String(pipeline.planRevision),
      stepCount: steps.length,
    },
    steps: steps.map((rawStep, index) => {
      const step = isRecord(rawStep) ? rawStep : {};
      return {
        stepIndex: index,
        label: typeof step.label === 'string' ? step.label : null,
        scope: typeof step.scope === 'string' ? step.scope : null,
        model: typeof step.model === 'string' ? step.model : null,
        skipIf: typeof step.skipIf === 'string' ? step.skipIf : typeof step.skip_if === 'string' ? step.skip_if : null,
        parallel: booleanFlag(step.parallel),
        dependsOnJson: step.dependsOn === undefined ? null : canonicalJson(step.dependsOn),
        taskIdsJson: step.taskIds === undefined ? null : canonicalJson(step.taskIds),
        writeScopesJson: step.writeScopes === undefined ? null : canonicalJson(step.writeScopes),
        agents: pipelineAgents(step),
      };
    }),
  };
};

const normalizeArtifacts = (manifest) => {
  const artifacts = [];
  const skipped = [];
  const seen = new Set();
  for (const [index, entry] of (manifest.artifacts ?? []).entries()) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || entry.id === '') {
      skipped.push(`artifacts[${index}] has no id`);
      continue;
    }
    if (seen.has(entry.id)) {
      skipped.push(`artifacts[${index}] duplicates id "${entry.id}"`);
      continue;
    }
    seen.add(entry.id);
    const receipt = isRecord(entry.receipt) ? entry.receipt : {};
    const timestamps = isRecord(entry.timestamps) ? entry.timestamps : {};
    artifacts.push({
      artifactId: entry.id,
      producer: typeof entry.producer === 'string' ? entry.producer : null,
      status: typeof entry.status === 'string' ? entry.status : null,
      outcome: typeof receipt.outcome === 'string' ? receipt.outcome : null,
      summary: typeof receipt.summary === 'string' ? receipt.summary : typeof entry.summary === 'string' ? entry.summary : null,
      receiptAttemptId:
        typeof receipt.attemptId === 'string'
          ? receipt.attemptId
          : typeof entry.attemptId === 'string'
            ? entry.attemptId
            : null,
      createdAt: isoTimestamp(timestamps.createdAt),
      updatedAt: isoTimestamp(timestamps.updatedAt),
      completedAt: isoTimestamp(timestamps.completedAt),
      acIdsJson: canonicalJson(Array.isArray(entry.acceptanceCriteriaIds) ? entry.acceptanceCriteriaIds : []),
      taskIdsJson: canonicalJson(Array.isArray(entry.taskIds) ? entry.taskIds : []),
      authoritative: (Array.isArray(entry.authoritativePaths) ? entry.authoritativePaths : []).filter(
        (value) => typeof value === 'string' && value !== '',
      ),
      evidence: (Array.isArray(receipt.evidencePaths) ? receipt.evidencePaths : []).filter(
        (value) => typeof value === 'string' && value !== '',
      ),
    });
  }
  return { artifacts, skipped };
};

const taskTitle = (parsed, slug) =>
  parsed.goal?.title || parsed.brief?.title || parsed.status?.slug || slug;

const eventRows = (metrics, slug) =>
  (metrics.events ?? []).map((event, index) => normalizeEvent(event, index, slug));

const UPSERT_TASK_SQL = `
INSERT INTO tasks (
  slug, title, intent, profile, spec_mode, complexity, phase, state, pipeline_index,
  current_agent, awaiting_human_gate, metrics_run_id, routing_summary, routing_json,
  context_budget, plan_revision, step_count, start_at, end_at, updated_at,
  projected_at, last_seen_at, content_hash, file_count, document_bytes,
  parse_error_count, first_seen_at, absent_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
ON CONFLICT(slug) DO UPDATE SET
  title = COALESCE(excluded.title, tasks.title),
  intent = COALESCE(excluded.intent, tasks.intent),
  profile = COALESCE(excluded.profile, tasks.profile),
  spec_mode = COALESCE(excluded.spec_mode, tasks.spec_mode),
  complexity = COALESCE(excluded.complexity, tasks.complexity),
  phase = COALESCE(excluded.phase, tasks.phase),
  state = COALESCE(excluded.state, tasks.state),
  pipeline_index = COALESCE(excluded.pipeline_index, tasks.pipeline_index),
  current_agent = COALESCE(excluded.current_agent, tasks.current_agent),
  awaiting_human_gate = CASE WHEN ? THEN excluded.awaiting_human_gate ELSE tasks.awaiting_human_gate END,
  metrics_run_id = COALESCE(excluded.metrics_run_id, tasks.metrics_run_id),
  routing_summary = COALESCE(excluded.routing_summary, tasks.routing_summary),
  routing_json = COALESCE(excluded.routing_json, tasks.routing_json),
  context_budget = COALESCE(excluded.context_budget, tasks.context_budget),
  plan_revision = COALESCE(excluded.plan_revision, tasks.plan_revision),
  step_count = COALESCE(excluded.step_count, tasks.step_count),
  start_at = COALESCE(excluded.start_at, tasks.start_at),
  end_at = COALESCE(excluded.end_at, tasks.end_at),
  updated_at = COALESCE(excluded.updated_at, tasks.updated_at),
  projected_at = excluded.projected_at,
  last_seen_at = excluded.last_seen_at,
  content_hash = excluded.content_hash,
  file_count = excluded.file_count,
  document_bytes = excluded.document_bytes,
  parse_error_count = excluded.parse_error_count,
  absent_at = NULL
`;

const upsertTask = (db, row) => {
  db.prepare(UPSERT_TASK_SQL).run(
    row.slug,
    row.title,
    row.intent,
    row.profile,
    row.specMode,
    row.complexity,
    row.phase,
    row.state,
    row.pipelineIndex,
    row.currentAgent,
    row.awaitingHumanGate,
    row.metricsRunId,
    row.routingSummary,
    row.routingJson,
    row.contextBudget,
    row.planRevision,
    row.stepCount,
    row.startAt,
    row.endAt,
    row.updatedAt,
    row.projectedAt,
    row.lastSeenAt,
    row.contentHash,
    row.fileCount,
    row.documentBytes,
    row.parseErrorCount,
    row.firstSeenAt,
    row.statusParsed,
  );
};

const replacePipeline = (db, slug, pipeline) => {
  db.prepare('DELETE FROM pipeline_steps WHERE task_slug = ?').run(slug);
  const stepStatement = db.prepare(
    `INSERT INTO pipeline_steps(
       task_slug, step_index, label, scope, model, skip_if, parallel,
       depends_on_json, task_ids_json, write_scopes_json
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const agentStatement = db.prepare(
    'INSERT INTO pipeline_step_agents(task_slug, step_index, ordinal, agent) VALUES (?, ?, ?, ?)',
  );
  for (const step of pipeline.steps) {
    stepStatement.run(
      slug,
      step.stepIndex,
      step.label,
      step.scope,
      step.model,
      step.skipIf,
      step.parallel,
      step.dependsOnJson,
      step.taskIdsJson,
      step.writeScopesJson,
    );
    step.agents.forEach((agent, ordinal) => {
      agentStatement.run(slug, step.stepIndex, ordinal, agent);
    });
  }
};

const replaceEvents = (db, slug, events) => {
  db.prepare('DELETE FROM events WHERE task_slug = ?').run(slug);
  const statement = db.prepare(
    `INSERT OR IGNORE INTO events(
       event_id, task_slug, seq, type, at, attempt_id, step_index, step_label, agent, role,
       attempt_no, outcome, gate_started_event_id, wave_id, parallel_group_id, duration_ms,
       source, attribution_confidence, payload_json
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const event of events) {
    statement.run(
      event.eventId,
      slug,
      event.seq,
      event.type,
      event.at,
      event.attemptId,
      event.stepIndex,
      event.stepLabel,
      event.agent,
      event.role,
      event.attemptNo,
      event.outcome,
      event.gateStartedEventId,
      event.waveId,
      event.parallelGroupId,
      event.durationMs,
      event.source,
      event.attributionConfidence,
      event.payloadJson,
    );
  }
};

const replaceAttempts = (db, slug, attempts) => {
  db.prepare('DELETE FROM attempts WHERE task_slug = ?').run(slug);
  const statement = db.prepare(
    `INSERT OR IGNORE INTO attempts(
       attempt_id, task_slug, step_index, step_label, agent, role, attempt_no, wave_id,
       parallel_group_id, started_at, finished_at, duration_ms, outcome, source,
       attribution_confidence, is_current
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const attempt of attempts) {
    statement.run(
      attempt.attemptId,
      slug,
      attempt.stepIndex,
      attempt.stepLabel,
      attempt.agent,
      attempt.role,
      attempt.attemptNo,
      attempt.waveId,
      attempt.parallelGroupId,
      attempt.startedAt,
      attempt.finishedAt,
      attempt.durationMs,
      attempt.outcome,
      attempt.source,
      attempt.attributionConfidence,
      attempt.isCurrent,
    );
  }
};

const replaceGates = (db, slug, gates) => {
  db.prepare('DELETE FROM gates WHERE task_slug = ?').run(slug);
  const statement = db.prepare(
    'INSERT OR IGNORE INTO gates(start_event_id, task_slug, started_at, end_event_id, ended_at, duration_ms) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const gate of gates) {
    statement.run(gate.startEventId, slug, gate.startedAt, gate.endEventId, gate.endedAt, gate.durationMs);
  }
};

const replaceArtifacts = (db, slug, artifacts) => {
  db.prepare('DELETE FROM artifacts WHERE task_slug = ?').run(slug);
  const artifactStatement = db.prepare(
    `INSERT INTO artifacts(
       task_slug, artifact_id, producer, status, outcome, summary, receipt_attempt_id,
       created_at, updated_at, completed_at, ac_ids_json, task_ids_json
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const pathStatement = db.prepare(
    'INSERT INTO artifact_paths(task_slug, artifact_id, kind, ordinal, path) VALUES (?, ?, ?, ?, ?)',
  );
  for (const artifact of artifacts) {
    artifactStatement.run(
      slug,
      artifact.artifactId,
      artifact.producer,
      artifact.status,
      artifact.outcome,
      artifact.summary,
      artifact.receiptAttemptId,
      artifact.createdAt,
      artifact.updatedAt,
      artifact.completedAt,
      artifact.acIdsJson,
      artifact.taskIdsJson,
    );
    artifact.authoritative.forEach((value, ordinal) => {
      pathStatement.run(slug, artifact.artifactId, 'authoritative', ordinal, value);
    });
    artifact.evidence.forEach((value, ordinal) => {
      pathStatement.run(slug, artifact.artifactId, 'evidence', ordinal, value);
    });
  }
};

const replacePrompts = (db, slug, parsed) => {
  db.prepare('DELETE FROM prompts WHERE task_slug = ?').run(slug);
  const statement = db.prepare(
    `INSERT INTO prompts(task_slug, seq, source, command, captured_at, language, content, sha256, bytes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insert = (seq, entry) => {
    statement.run(
      slug,
      seq,
      entry.source ?? null,
      entry.command ?? null,
      entry.capturedAt ?? null,
      entry.language ?? null,
      entry.content,
      sha256(entry.content),
      Buffer.byteLength(entry.content, 'utf8'),
    );
  };
  if (parsed.prompt) {
    insert(0, {
      source: parsed.prompt.meta.source ?? 'user',
      command: parsed.prompt.meta.command ?? null,
      capturedAt: isoTimestamp(parsed.prompt.meta.capturedAt),
      language: parsed.prompt.meta.language ?? null,
      content: parsed.prompt.content,
    });
  }
  for (const entry of parsed.promptLog?.entries ?? []) {
    if (entry.seq === 0) continue;
    insert(entry.seq, entry);
  }
};

const replaceOutcome = (db, slug, outcome) => {
  if (!outcome) {
    db.prepare('DELETE FROM outcomes WHERE task_slug = ?').run(slug);
    return;
  }
  db.prepare(
    `INSERT INTO outcomes(
       task_slug, goal_achieved, value, review_total, review_fair, review_rejected,
       review_open, review_rework, body, sha256
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(task_slug) DO UPDATE SET
       goal_achieved = excluded.goal_achieved,
       value = excluded.value,
       review_total = excluded.review_total,
       review_fair = excluded.review_fair,
       review_rejected = excluded.review_rejected,
       review_open = excluded.review_open,
       review_rework = excluded.review_rework,
       body = excluded.body,
       sha256 = excluded.sha256`,
  ).run(
    slug,
    outcome.goalAchieved,
    outcome.value,
    outcome.reviewTotal,
    outcome.reviewFair,
    outcome.reviewRejected,
    outcome.reviewOpen,
    outcome.reviewRework,
    outcome.body,
    sha256(outcome.body),
  );
};

const replaceReviewLedger = (db, slug, ledger) => {
  db.prepare('DELETE FROM review_ledger WHERE task_slug = ?').run(slug);
  if (!ledger) return;
  const statement = db.prepare(
    `INSERT INTO review_ledger(task_slug, row_id, at, source, summary, fair, disposition, evidence, signature)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const row of ledger.rows) {
    statement.run(slug, row.id, row.at, row.source, row.summary, row.fair, row.disposition, row.evidence, row.signature);
  }
};

const upsertDocuments = (db, slug, files, projectedAt) => {
  const existing = new Set(
    db.prepare('SELECT path FROM documents WHERE task_slug = ?').all(slug).map((row) => row.path),
  );
  const statement = db.prepare(
    `INSERT INTO documents(
       task_slug, path, sha256, bytes, media_type, is_text, content, content_omitted,
       parse_error, projected_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(task_slug, path) DO UPDATE SET
       sha256 = excluded.sha256,
       bytes = excluded.bytes,
       media_type = excluded.media_type,
       is_text = excluded.is_text,
       content = CASE WHEN documents.sha256 = excluded.sha256 THEN documents.content ELSE excluded.content END,
       content_omitted = CASE
         WHEN documents.sha256 = excluded.sha256 AND documents.content_omitted = 'retention' THEN 'retention'
         ELSE excluded.content_omitted
       END,
       parse_error = excluded.parse_error,
       projected_at = excluded.projected_at`,
  );
  for (const file of files) {
    const document = readDocument(file);
    statement.run(
      slug,
      file.path,
      file.sha256,
      file.bytes,
      document.mediaType,
      document.isText,
      document.content,
      document.contentOmitted,
      document.parseError,
      projectedAt,
    );
    existing.delete(file.path);
  }
  for (const stale of existing) {
    db.prepare('DELETE FROM documents WHERE task_slug = ? AND path = ?').run(slug, stale);
  }
};

const setDocumentError = (db, slug, filePath, reason) => {
  db.prepare('UPDATE documents SET parse_error = ? WHERE task_slug = ? AND path = ?').run(reason, slug, filePath);
};

const rebuildSearch = (db, slug, parsed, files) => {
  db.prepare('DELETE FROM search_fts WHERE task_slug = ?').run(slug);
  const insert = db.prepare(
    'INSERT INTO search_fts(task_slug, doc_path, kind, body) VALUES (?, ?, ?, ?)',
  );
  const titles = [parsed.goal?.title, parsed.brief?.title].filter(Boolean);
  const artifactText =
    parsed.manifest?.artifacts
      ?.map((entry) => `${entry.id ?? ''} ${entry.receipt?.summary ?? entry.summary ?? ''} ${(entry.acceptanceCriteriaIds ?? []).join(' ')}`)
      .join('\n') ?? '';
  insert.run(slug, '', 'task', [slug, ...titles, artifactText].join('\n'));
  for (const file of files) {
    const document = readDocument(file);
    if (!document.content) continue;
    insert.run(slug, file.path, 'document', document.content);
  }
  if (parsed.prompt) insert.run(slug, 'prompt.md', 'prompt', parsed.prompt.content);
  for (const entry of parsed.promptLog?.entries ?? []) {
    insert.run(slug, `prompt-log.md#${entry.seq}`, 'prompt', entry.content);
  }
};

const projectTask = ({ db, teamRoot, slug, now, searchMode, deadlineAt }) => {
  const taskDir = path.join(teamRoot, 'tasks', slug);
  const files = walkTaskDirectory(taskDir, deadlineAt);
  const contentHash = taskContentHash(files);
  const existing = db.prepare('SELECT content_hash, absent_at FROM tasks WHERE slug = ?').get(slug);
  if (existing && existing.content_hash === contentHash && existing.absent_at === null) {
    db.prepare('UPDATE tasks SET last_seen_at = ? WHERE slug = ?').run(now, slug);
    return { status: 'unchanged', errors: [] };
  }

  const parsed = parseKnown(taskDir, slug);
  const errors = [...parsed.errors];
  const metrics = parsed.metrics ? eventRows(parsed.metrics, slug) : null;
  const pipeline = parsed.pipeline ? normalizePipeline(parsed.pipeline) : null;
  const artifacts = parsed.manifest ? normalizeArtifacts(parsed.manifest) : null;
  for (const skipped of artifacts?.skipped ?? []) {
    errors.push({ path: `${slug}/${KNOWN_FILES.manifest}`, reason: skipped });
  }
  const attempts = metrics ? deriveAttempts(metrics, parsed.status) : null;
  const gates = metrics ? deriveGates(metrics) : null;
  const times = metrics ? deriveTaskTimes(metrics) : null;
  const documentBytes = files.reduce((sum, file) => sum + (file.bytes ?? 0), 0);

  db.exec('BEGIN IMMEDIATE');
  try {
    upsertTask(db, {
      slug,
      title: taskTitle(parsed, slug),
      intent: pipeline?.values.intent ?? parsed.status?.intent ?? null,
      profile: pipeline?.values.profile ?? parsed.status?.profile ?? null,
      specMode: pipeline?.values.specMode ?? null,
      complexity: pipeline?.values.complexity ?? null,
      phase: parsed.status?.phase ?? null,
      state: parsed.status?.state ?? null,
      pipelineIndex: integerOrNull(parsed.status?.pipelineIndex),
      currentAgent: parsed.status?.currentAgent ?? null,
      awaitingHumanGate: booleanFlag(parsed.status?.awaitingHumanGate),
      metricsRunId: parsed.status?.metricsRunId ?? parsed.metrics?.task?.runId ?? null,
      routingSummary: pipeline?.values.routingSummary ?? null,
      routingJson: pipeline?.values.routingJson ?? null,
      contextBudget: pipeline?.values.contextBudget ?? null,
      planRevision: pipeline?.values.planRevision ?? null,
      stepCount: pipeline?.values.stepCount ?? null,
      startAt: times?.startAt ?? null,
      endAt: times?.endAt ?? null,
      updatedAt: isoTimestamp(parsed.status?.updatedAt),
      projectedAt: now,
      lastSeenAt: now,
      contentHash,
      fileCount: files.length,
      documentBytes,
      parseErrorCount: errors.length,
      firstSeenAt: now,
      statusParsed: parsed.status ? 1 : 0,
    });
    if (pipeline) replacePipeline(db, slug, pipeline);
    if (metrics) {
      replaceEvents(db, slug, metrics);
      replaceAttempts(db, slug, attempts);
      replaceGates(db, slug, gates);
    }
    if (artifacts) replaceArtifacts(db, slug, artifacts.artifacts);
    replacePrompts(db, slug, parsed);
    if (parsed.outcome || !parsed.outcomeExists) replaceOutcome(db, slug, parsed.outcome);
    if (parsed.reviewLedger || !parsed.reviewLedgerExists) replaceReviewLedger(db, slug, parsed.reviewLedger);
    upsertDocuments(db, slug, files, now);
    for (const error of errors) {
      const relative = error.path.startsWith(`${slug}/`) ? error.path.slice(slug.length + 1) : null;
      if (relative) setDocumentError(db, slug, relative, error.reason);
    }
    if (searchMode === SEARCH_MODE_FTS5) rebuildSearch(db, slug, parsed, files);
    db.exec('COMMIT');
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* the transaction may already be gone; the original error is the finding */
    }
    throw error;
  }
  return { status: existing ? 'updated' : 'inserted', errors };
};

/* --------------------------- search and lifecycle -------------------------- */

const escapeLike = (value) => value.replace(/[\\%_]/g, '\\$&');

// A punctuation-only token (`'`, `--`) becomes an empty FTS phrase and matched
// every row. Keep only tokens with a letter or digit; if none remain the search
// is empty, not "no filter".
const ftsTokens = (query) => query.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token));

const toFtsQuery = (tokens) =>
  tokens
    .map((token) => `"${token.replace(/"/g, '""')}"`)
    .join(' AND ');

/**
 * Minimal search used by the WP2 suite and reusable by the query layer: FTS5
 * `MATCH` when available, escaped `LIKE` otherwise. Never builds SQL from input.
 */
export function searchProjection(db, query, options = {}) {
  if (typeof query !== 'string' || query.trim() === '') return [];
  const tokens = ftsTokens(query);
  if (tokens.length === 0) return [];
  const limit = Number.isFinite(options.limit) ? Math.max(1, Math.min(200, options.limit)) : 50;
  const mode = options.mode ?? readSearchMode(db);
  if (mode === SEARCH_MODE_FTS5) {
    try {
      const rows = db
        .prepare(
          `SELECT task_slug AS taskSlug, doc_path, kind,
                  snippet(search_fts, 3, '', '', '…', 12) AS snippet
           FROM search_fts
           WHERE search_fts MATCH ?
           ORDER BY rank
           LIMIT ?`,
        )
        .all(toFtsQuery(tokens), limit)
        .map((row) => ({ ...row }));
      // An index created after the tree was already projected is empty until a
      // task changes; the LIKE path keeps search correct in that window.
      if (rows.length > 0) return rows;
    } catch {
      /* an FTS syntax edge falls through to LIKE instead of failing the query */
    }
  }
  const pattern = `%${escapeLike(query)}%`;
  return db
    .prepare(
      `SELECT task_slug AS taskSlug, path AS doc_path, 'document' AS kind, substr(content, 1, 200) AS snippet
       FROM documents
       WHERE content LIKE ? ESCAPE '\\'
       UNION ALL
       SELECT task_slug AS taskSlug, 'prompt.md' AS doc_path, 'prompt' AS kind, substr(content, 1, 200) AS snippet
       FROM prompts
       WHERE content LIKE ? ESCAPE '\\'
       LIMIT ?`,
    )
    .all(pattern, pattern, limit)
    .map((row) => ({ ...row }));
}

const hasSearchTable = (db) =>
  Boolean(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'search_fts'").get());

const markAbsent = (db, slug, at) =>
  db.prepare('UPDATE tasks SET absent_at = ? WHERE slug = ? AND absent_at IS NULL').run(at, slug).changes;

const maintainDatabase = (db, now) => {
  const retentionCutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const staleCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const absent = db
    .prepare('SELECT slug FROM tasks WHERE absent_at IS NOT NULL AND absent_at < ?')
    .all(retentionCutoff);
  let retained = 0;
  for (const row of absent) {
    const changed = db
      .prepare(
        "UPDATE documents SET content = NULL, content_omitted = 'retention' WHERE task_slug = ? AND content IS NOT NULL",
      )
      .run(row.slug).changes;
    if (hasSearchTable(db)) db.prepare('DELETE FROM search_fts WHERE task_slug = ?').run(row.slug);
    if (changed > 0) retained += 1;
  }
  db.prepare(
    `DELETE FROM sync_runs WHERE run_id NOT IN (
       SELECT run_id FROM sync_runs ORDER BY run_id DESC LIMIT ?
     )`,
  ).run(SYNC_RUN_RETENTION);
  db.prepare('DELETE FROM sync_runs WHERE finished_at IS NULL AND started_at < ?').run(staleCutoff);
  return { retained, now };
};

const updateRun = (db, runId, result) => {
  db.prepare(
    `UPDATE sync_runs SET finished_at = ?, inserted = ?, updated = ?, unchanged = ?, failed = ?,
       absent = ?, pruned = ?, rebuilt = ?, exit_code = ?, error = ? WHERE run_id = ?`,
  ).run(
    new Date().toISOString(),
    result.inserted,
    result.updated,
    result.unchanged,
    result.failed,
    result.absent,
    result.pruned,
    result.rebuilt,
    result.exitCode,
    result.error ?? null,
    runId,
  );
};

const resolveDeadline = (deadlineMs, slug) => {
  if (deadlineMs === null || deadlineMs === undefined || deadlineMs === '') {
    return Number.isFinite(defaultDeadline(slug)) ? Date.now() + defaultDeadline(slug) : Infinity;
  }
  const parsed = Number(deadlineMs);
  if (!Number.isFinite(parsed) || parsed < 0) teamDbFail('E_USAGE', '--deadline-ms must be a non-negative number', 3);
  return parsed === 0 ? Infinity : Date.now() + parsed;
};

const defaultDeadline = (slug) => (slug ? DEFAULT_SLUG_DEADLINE_MS : Infinity);

/**
 * Project a tree (or one slug) into the database.
 *
 * Returns the `SyncResult` shape; throws `TeamDbError` for database-level
 * failures, usage errors, and deadline expiry.
 */
export function syncProjection(options = {}) {
  const slug = options.slug ?? null;
  const maintain = Boolean(options.maintain || options.vacuum);
  const prune = Boolean(options.prune);
  const vacuum = Boolean(options.vacuum);
  if (slug && (prune || vacuum || options.maintain)) {
    teamDbFail('E_USAGE', '--maintain, --prune and --vacuum cannot be combined with --slug', 3);
  }
  const deadlineAt = resolveDeadline(options.deadlineMs, slug);
  const startedAt = new Date().toISOString();
  const handle = openTeamDb({
    teamRoot: options.teamRoot,
    dbPath: options.dbPath,
    rebuild: options.rebuild,
    noRebuild: options.noRebuild,
    searchMode: options.searchMode,
    env: options.env,
  });
  const { db } = handle;
  const result = {
    mode: slug ? 'slug' : 'full',
    startedAt,
    inserted: 0,
    updated: 0,
    unchanged: 0,
    failed: 0,
    absent: 0,
    pruned: 0,
    retained: 0,
    rebuilt: handle.rebuilt ? 1 : 0,
    exitCode: 0,
    errors: [],
    error: null,
  };
  const run = (() => {
    try {
      return db
        .prepare('INSERT INTO sync_runs(mode, started_at, rebuilt) VALUES (?, ?, ?)')
        .run(result.mode, startedAt, result.rebuilt);
    } catch (error) {
      db.close();
      if (isBusyError(error)) teamDbFail('E_DB_BUSY', `${handle.dbPath}: ${error.message}`, 2);
      if (isCorruptError(error)) teamDbFail('E_DB_CORRUPT', `${handle.dbPath}: ${error.message}`, 2);
      throw error;
    }
  })();
  const runId = Number(run.lastInsertRowid);

  try {
    const slugs = slug ? [slug] : listTaskDirectories(handle.teamRoot);
    for (const taskSlug of slugs) {
      if (Date.now() > deadlineAt) teamDbFail('E_DEADLINE', `projection deadline expired before ${taskSlug}`, 4);
      const taskDir = path.join(handle.teamRoot, 'tasks', taskSlug);
      const present = fs.existsSync(taskDir) && fs.lstatSync(taskDir).isDirectory();
      if (!present) {
        if (slug) result.absent += markAbsent(db, taskSlug, startedAt);
        continue;
      }
      try {
        const outcome = projectTask({
          db,
          teamRoot: handle.teamRoot,
          slug: taskSlug,
          now: new Date().toISOString(),
          searchMode: handle.searchMode,
          deadlineAt,
        });
        result[outcome.status] += 1;
        for (const error of outcome.errors) result.errors.push(error);
        if (outcome.errors.length > 0) result.failed += 1;
      } catch (error) {
        if (error instanceof TeamDbError) throw error;
        if (isBusyError(error)) teamDbFail('E_DB_BUSY', `${taskSlug}: ${error.message}`, 2);
        if (isCorruptError(error)) teamDbFail('E_DB_CORRUPT', `${taskSlug}: ${error.message}`, 2);
        result.failed += 1;
        result.errors.push({ path: `${taskSlug}`, reason: error.message });
      }
    }

    if (!slug) {
      const placeholders = slugs.map(() => '?').join(', ');
      const statement = slugs.length
        ? db.prepare(`UPDATE tasks SET absent_at = ? WHERE absent_at IS NULL AND slug NOT IN (${placeholders})`)
        : db.prepare('UPDATE tasks SET absent_at = ? WHERE absent_at IS NULL');
      result.absent += slugs.length ? statement.run(startedAt, ...slugs).changes : statement.run(startedAt).changes;
    }
    if (prune) result.pruned += db.prepare('DELETE FROM tasks WHERE absent_at IS NOT NULL').run().changes;
    if (maintain) {
      result.retained += maintainDatabase(db, startedAt).retained;
      if (!integrityCheck(db)) teamDbFail('E_DB_CORRUPT', `${handle.dbPath} failed PRAGMA integrity_check`, 2);
    } else if (!slug) {
      const quick = db.prepare('PRAGMA quick_check').get();
      if (!quick || Object.values(quick)[0] !== 'ok') {
        teamDbFail('E_DB_CORRUPT', `${handle.dbPath} failed PRAGMA quick_check`, 2);
      }
    }
    if (vacuum) {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      db.exec('VACUUM');
    }
    result.exitCode = result.failed > 0 ? 1 : 0;
    result.error = result.errors[0] ? `${result.errors[0].path}: ${result.errors[0].reason}` : null;
    updateRun(db, runId, result);
    chmodDatabaseFiles(handle.dbPath);
    return result;
  } catch (error) {
    result.exitCode = error instanceof TeamDbError ? error.exitCode : 2;
    result.error = error.message;
    try {
      updateRun(db, runId, result);
    } catch {
      /* the primary failure is the finding */
    }
    throw error;
  } finally {
    try {
      db.close();
    } catch {
      /* a close error after a successful commit is not a projection failure */
    }
  }
}

/** Human summary for a `sync` run. */
export function describeSyncResult(result) {
  return (
    `sync: inserted=${result.inserted} updated=${result.updated} unchanged=${result.unchanged} ` +
    `absent=${result.absent} failed=${result.failed} pruned=${result.pruned} rebuilt=${result.rebuilt}`
  );
}
