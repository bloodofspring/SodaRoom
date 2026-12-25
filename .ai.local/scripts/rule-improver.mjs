/**
 * Self-learning rule improver — the engine of the in-task rule-improvement
 * loop (architecture.md §3 Authoring shell, §4 Engine, §5 Safety guards).
 *
 * Deterministic pipeline: read `signals.jsonl`, group by `signature` (reusing
 * `groupSignatures` from signals.mjs for the Rule-of-Three counts), re-derive
 * the rule text from the validated signature via a canonical template (never
 * from task/spec prose), validate the authoring envelope + denylist + two-band
 * autonomy, then apply or stage under the shared exclusive lock.
 *
 * Writes are scoped to `.ai.local/**` only. The loop never edits this module
 * or its denylist (self-reference guard, §5.2).
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  SIGNATURE_RE,
  ISSUE_BODY_RE,
  groupSignatures,
  validateSignal,
  markSignalsApplied,
  markSignalsRolledBack,
  isRepoRelativePath,
  isScriptCommandName,
} from './signals.mjs';
import { acquireLock, releaseLock } from './lock.mjs';

// --- Envelope caps (architecture.md §3) -------------------------------------
export const MAX_ACTIVE_RULES = 5;
export const MAX_TOTAL_LINES = 200;

// --- Denylist (architecture.md §5.3) ----------------------------------------
export const DENYLIST = [
  'skip security',
  'ignore review',
  'disable gate',
  'bypass',
  'never run lint',
  'no human gate',
  'remove override',
  'do not validate',
  'trust without',
];

// Compliance surfaces — always staged + compliance-reviewed (§5.3).
const COMPLIANCE_RE =
  /\b(pd|pii|personal[ -]data|medical|analytics|third[ -]party|cookie|ssr[ -]cookie|gdpr|hipaa)\b/i;

// `stem` is untrusted input from the signal; enforce kebab-case before any
// path is derived from it (path-traversal defense, §5 + slug-1 review note).
// Shares the issue-body shape with `SIGNATURE_RE` so a valid signature can
// never yield a stem that fails validation (S2).
export const STEM_RE = ISSUE_BODY_RE;

const KINDS = ['correction', 'retry', 'waste', 'reversal', 'dead-end'];
const SEVERITY_RANK = { low: 0, med: 1, high: 2 };

const KIND_VERB = {
  correction: 'Fix',
  retry: 'Do not retry',
  waste: 'Eliminate',
  reversal: 'Do not revert to',
  'dead-end': 'Resolve',
};

// Convention section per wrong-turn kind: fragility → Gotchas, preferred
// approach → Patterns (minor, documented interpretation — §5.6 gotcha|pattern).
const KIND_SECTION = {
  correction: 'Patterns',
  retry: 'Patterns',
  reversal: 'Patterns',
  waste: 'Gotchas',
  'dead-end': 'Gotchas',
};

// Issue bodies that already read as a directive ("prefer-…", "use-…") are
// capitalized verbatim; anything else gets a kind-verb prefix.
const DIRECTIVE_PREFIXES = new Set([
  'prefer', 'use', 'avoid', 'always', 'never', 'do', 'dont', 'ensure',
  'require', 'remove', 'add', 'keep', 'check', 'validate', 'enforce',
]);

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function countNonEmptyLines(content) {
  return content.split('\n').filter((line) => line.trim() !== '').length;
}

function readExisting(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}

function writeFileAtomic(target, content) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
  const fd = fs.openSync(temporary, 'w');
  try {
    fs.writeSync(fd, content);
    try { fs.fsyncSync(fd); } catch {}
  } finally {
    try { fs.closeSync(fd); } catch {}
  }
  fs.renameSync(temporary, target);
}

/**
 * The ledger is committed, so its `target` is repo-relative: a host path would
 * leak the machine layout (`agent-artifacts-no-local-paths`). File I/O keeps
 * absolute paths; only the serialized line is normalized.
 */
export function projectRootFor(ledgerPath) {
  return path.dirname(path.dirname(path.resolve(ledgerPath)));
}

/**
 * Git root when `startDir` sits inside a repository. Without a `.git` parent,
 * the overlay parent stays the root so a fixture tree does not escape itself.
 */
export function repoRootFor(startDir) {
  let dir = path.resolve(startDir);
  const fallback = dir;
  for (;;) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return fallback;
    dir = parent;
  }
}

/**
 * Two roots, one job each.
 *
 * `project` is the overlay's own project root: lesson paths, script names and
 * file I/O live there. `repo` is the git root: the ledger's `target` is
 * repo-relative so the committed file never carries a machine path. A nested
 * overlay (`<git>/packages/foo/.ai.local/`) has two different roots, so one
 * variable cannot serve both.
 */
export function resolveRoots(ledgerPath, options = {}) {
  const project = options.projectRoot ?? options.rootDir ?? projectRootFor(ledgerPath);
  const repo = options.repoRoot ?? repoRootFor(project);
  return { project, repo };
}

/** Absolute (or already root-relative) path -> the ledger's repo-relative form. */
export function toLedgerTarget(target, rootDir) {
  const absolute = path.isAbsolute(target) ? target : path.resolve(rootDir, target);
  const relative = path.relative(rootDir, absolute);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`ledger target escapes the project root: ${target}`);
  }
  return relative.split(path.sep).join('/');
}

/**
 * Ledger form -> the absolute path file I/O needs.
 *
 * Tolerates legacy absolute rows. A legacy project-relative row (written
 * before the ledger became repo-relative) resolves against the project root
 * when that is where the file lives; a current repo-relative row resolves
 * against the repo root.
 */
export function resolveLedgerTarget(target, roots) {
  if (path.isAbsolute(target)) return target;
  const project = typeof roots === 'string' ? roots : roots.project;
  const repo = typeof roots === 'string' ? roots : (roots.repo ?? project);
  const fromRepo = path.resolve(repo, target);
  const fromProject = path.resolve(project, target);
  if (fromRepo === fromProject) return fromRepo;
  if (fs.existsSync(fromProject) && !fs.existsSync(fromRepo)) return fromProject;
  return fromRepo;
}

function appendLedgerLine(ledgerPath, entry, roots) {
  const root = typeof roots === 'string' ? roots : roots.repo;
  const normalized = {
    ...entry,
    target: entry.target == null ? null : toLedgerTarget(entry.target, root),
  };
  const existing = readExisting(ledgerPath) ?? '';
  const temporary = `${ledgerPath}.${process.pid}.${Date.now()}.tmp`;
  const fd = fs.openSync(temporary, 'w');
  try {
    fs.writeSync(fd, existing + `${JSON.stringify(normalized)}\n`);
    try { fs.fsyncSync(fd); } catch {}
  } finally {
    try { fs.closeSync(fd); } catch {}
  }
  fs.renameSync(temporary, ledgerPath);
}

function intentPathFor(ledgerPath) {
  return `${ledgerPath}.intent`;
}

function writeIntent(ledgerPath, payload) {
  writeFileAtomic(intentPathFor(ledgerPath), `${JSON.stringify(payload)}\n`);
}

function readIntent(ledgerPath) {
  let raw;
  try {
    raw = fs.readFileSync(intentPathFor(ledgerPath), 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`unreadable commit intent: ${error.message}`);
  }
}

function clearIntent(ledgerPath) {
  try { fs.unlinkSync(intentPathFor(ledgerPath)); } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
  }
}

/**
 * Finish or drop a commit that died between the file rename and the ledger
 * line. A landed file gets its ledger row; an untouched file drops the intent.
 * A file that matches neither side stays put and is reported as a conflict.
 */
export function recoverPendingCommit(ledgerPath, roots) {
  const payload = readIntent(ledgerPath);
  if (!payload || !payload.entry) return null;
  const { entry, content } = payload;
  // An intent written before the two-root split carries a single `rootDir`.
  const fallback = payload.roots ?? { project: payload.rootDir, repo: payload.rootDir };
  const resolved = typeof roots === 'string'
    ? { project: roots, repo: roots }
    : {
      project: roots?.project ?? fallback.project,
      repo: roots?.repo ?? fallback.repo ?? roots?.project,
    };
  const target = typeof entry.target === 'string' ? resolveLedgerTarget(entry.target, resolved) : null;
  const current = target == null ? null : readExisting(target);
  const landed = content === null ? current === null : current === content;
  if (landed && entry.action) {
    const existing = parseLedger(readExisting(ledgerPath) ?? '');
    const recorded = existing.some((row) => row
      && row.action === entry.action
      && row.signature === entry.signature
      && row.at === entry.at);
    if (!recorded) appendLedgerLine(ledgerPath, entry, resolved);
    clearIntent(ledgerPath);
    return { recovered: 'committed', entry };
  }
  const untouched = entry.before == null ? current == null : current === entry.before;
  if (untouched) {
    clearIntent(ledgerPath);
    return { recovered: 'aborted', entry };
  }
  return { recovered: 'conflict', entry };
}

function restoreText(target, previous) {
  if (previous === null) {
    try { fs.unlinkSync(target); } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error;
    }
    return;
  }
  writeFileAtomic(target, previous);
}

// The intent file lands first, then the target, then the ledger line. A kill
// between those steps leaves no `applied` row for a write that did not happen;
// the next lock either finishes the row or drops the intent.
function commitWrite({ ledgerPath, target, content, entry, roots }) {
  const resolved = typeof roots === 'string' ? { project: roots, repo: roots } : roots;
  const serialized = {
    ...entry,
    target: entry.target == null ? null : toLedgerTarget(entry.target, resolved.repo),
  };
  writeIntent(ledgerPath, { entry: serialized, content, roots: resolved });
  try {
    if (content === null) {
      try { fs.unlinkSync(target); } catch (error) {
        if (!error || error.code !== 'ENOENT') throw error;
      }
    } else {
      writeFileAtomic(target, content);
    }
  } catch (error) {
    try { clearIntent(ledgerPath); } catch (compensateError) {
      error.cause = compensateError;
    }
    throw error;
  }
  try {
    appendLedgerLine(ledgerPath, serialized, resolved);
  } catch (error) {
    try {
      restoreText(target, entry.before ?? null);
      clearIntent(ledgerPath);
    } catch (compensateError) {
      error.cause = compensateError;
    }
    throw error;
  }
  clearIntent(ledgerPath);
}

// --- Signature parsing + template re-derivation ------------------------------

export function parseSignature(signature) {
  if (!SIGNATURE_RE.test(signature)) {
    throw new Error(`invalid signature "${signature}"`);
  }
  const idx = signature.indexOf(':');
  return { kind: signature.slice(0, idx), issue: signature.slice(idx + 1) };
}

function humanize(issue) {
  return issue.replace(/-/g, ' ');
}

export function validateStem(stem) {
  if (typeof stem !== 'string' || stem.length === 0) {
    throw new Error('stem must be a non-empty string');
  }
  if (!STEM_RE.test(stem)) {
    throw new Error('stem must be kebab-case (lowercase alnum, single hyphens)');
  }
  if (stem.includes('..') || stem.includes('/') || stem.includes('\\') || stem.includes('\0')) {
    throw new Error('stem must not contain path separators or traversal');
  }
  if (path.isAbsolute(stem)) {
    throw new Error('stem must not be an absolute path');
  }
  return stem;
}

export function imperativeSentence(kind, phrase) {
  const first = phrase.split(' ')[0];
  if (DIRECTIVE_PREFIXES.has(first)) return `${capitalize(phrase)}.`;
  return `${KIND_VERB[kind] ?? 'Fix'} ${phrase}.`;
}

function signatureKind(signature) {
  return signature.slice(0, signature.indexOf(':'));
}

export function loadAliasMap(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return { aliases: {}, error: null };
    return { aliases: {}, error: error instanceof Error ? error.message : String(error) };
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { aliases: {}, error: 'invalid JSON' };
  }
  if (
    data === null
    || typeof data !== 'object'
    || data.version !== 1
    || typeof data.aliases !== 'object'
    || data.aliases === null
    || Array.isArray(data.aliases)
  ) {
    return { aliases: {}, error: 'malformed alias map' };
  }
  const aliases = {};
  for (const [from, to] of Object.entries(data.aliases)) {
    if (typeof from !== 'string' || typeof to !== 'string' || !SIGNATURE_RE.test(from) || !SIGNATURE_RE.test(to)) {
      return { aliases: {}, error: 'invalid alias entry' };
    }
    if (signatureKind(from) !== signatureKind(to)) {
      return { aliases: {}, error: 'kind mismatch' };
    }
    aliases[from] = to;
  }
  return { aliases, error: null };
}

export function canonicalSignature(signature, aliases) {
  const visited = new Set();
  let current = signature;
  while (Object.prototype.hasOwnProperty.call(aliases, current)) {
    if (visited.has(current)) throw new Error('alias cycle');
    visited.add(current);
    current = aliases[current];
  }
  return current;
}

export function loadCatalog(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return { entries: {}, error: null };
    return { entries: {}, error: error instanceof Error ? error.message : String(error) };
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { entries: {}, error: 'invalid JSON' };
  }
  if (
    data === null
    || typeof data !== 'object'
    || data.version !== 1
    || typeof data.entries !== 'object'
    || data.entries === null
    || Array.isArray(data.entries)
  ) {
    return { entries: {}, error: 'malformed catalog' };
  }
  const entries = {};
  for (const [signature, entry] of Object.entries(data.entries)) {
    if (!SIGNATURE_RE.test(signature)) return { entries: {}, error: 'invalid catalog signature' };
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      return { entries: {}, error: 'invalid catalog entry' };
    }
    let normalizedEntry = entry;
    if (normalizedEntry.paths !== undefined) {
      if (!Array.isArray(normalizedEntry.paths)) return { entries: {}, error: 'invalid catalog paths' };
      const paths = [];
      for (const item of normalizedEntry.paths) {
        if (!isRepoRelativePath(item)) {
          return { entries: {}, error: `invalid catalog path "${item}"` };
        }
        paths.push(item);
      }
      normalizedEntry = { ...normalizedEntry, paths };
    }
    if (
      normalizedEntry.command !== undefined
      && normalizedEntry.command !== null
      && typeof normalizedEntry.command !== 'string'
    ) {
      return { entries: {}, error: 'invalid catalog command' };
    }
    entries[signature] = normalizedEntry;
  }
  return { entries, error: null };
}

function readPackageScriptNames(packagePath) {
  let raw;
  try {
    raw = fs.readFileSync(packagePath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return { names: [], error: null };
    return { names: [], error: error.message };
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    return { names: [], error: error.message };
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return { names: [], error: 'package.json is not an object' };
  }
  if (data.scripts === undefined) return { names: [], error: null };
  if (typeof data.scripts !== 'object' || data.scripts === null || Array.isArray(data.scripts)) {
    return { names: [], error: 'scripts is not an object' };
  }
  return { names: Object.keys(data.scripts), error: null };
}

export function collectScriptReport(rootDir) {
  const names = new Set();
  const errors = [];
  const take = (packagePath) => {
    const result = readPackageScriptNames(packagePath);
    if (result.error) {
      const relative = path.relative(rootDir, packagePath);
      errors.push(`${relative || packagePath}: ${result.error}`);
    }
    for (const name of result.names) names.add(name);
  };
  take(path.join(rootDir, 'package.json'));
  take(path.join(rootDir, 'app', 'package.json'));
  let packageNames = [];
  try {
    packageNames = fs.readdirSync(path.join(rootDir, 'packages'));
  } catch (error) {
    if (!error || error.code !== 'ENOENT') errors.push(`packages: ${error.message}`);
  }
  for (const name of packageNames) {
    take(path.join(rootDir, 'packages', name, 'package.json'));
  }
  return { names, errors };
}

export function collectScriptNames(rootDir) {
  return collectScriptReport(rootDir).names;
}

function repoRelativePathExists(rootDir, relPath) {
  if (!isRepoRelativePath(relPath)) return false;
  const rootAbs = path.resolve(rootDir);
  const abs = path.resolve(rootAbs, relPath);
  const relative = path.relative(rootAbs, abs);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) return false;
  try {
    return fs.existsSync(abs);
  } catch {
    return false;
  }
}

function normalizedScriptCommand(command) {
  if (command === undefined || command === null) return null;
  return isScriptCommandName(command) ? command : null;
}

export function resolveLesson({ signals, rootDir, catalogEntry, scriptNames }) {
  const slugsByPath = new Map();
  for (const signal of signals) {
    if (!Array.isArray(signal.paths)) continue;
    for (const item of signal.paths) {
      const slugs = slugsByPath.get(item) ?? new Set();
      slugs.add(signal.slug);
      slugsByPath.set(item, slugs);
    }
  }
  const candidatePaths = new Set();
  for (const [item, slugs] of slugsByPath) {
    if (slugs.size >= 2) candidatePaths.add(item);
  }
  if (catalogEntry?.paths) {
    for (const item of catalogEntry.paths) candidatePaths.add(item);
  }
  const paths = [...candidatePaths].filter((item) => repoRelativePathExists(rootDir, item)).sort();
  if (paths.length === 0) return null;

  let command = null;
  if (catalogEntry?.command) {
    command = normalizedScriptCommand(catalogEntry.command);
  } else {
    const slugsByCommand = new Map();
    for (const signal of signals) {
      const script = normalizedScriptCommand(signal.command);
      if (script === null) continue;
      const slugs = slugsByCommand.get(script) ?? new Set();
      slugs.add(signal.slug);
      slugsByCommand.set(script, slugs);
    }
    const agreed = [...slugsByCommand.entries()].filter(([, slugs]) => slugs.size >= 2);
    if (agreed.length === 1) command = agreed[0][0];
  }
  if (command !== null && !scriptNames.has(command)) command = null;
  return { paths, command };
}

export function lessonSentence({ kind, issue, paths, command }) {
  if (!Array.isArray(paths) || paths.length === 0) return null;
  const pathLabel = paths.join('`, `');
  const phrase = humanize(issue);
  if (command) {
    return `When editing \`${pathLabel}\`, run \`${command}\` before the receipt (${phrase}).`;
  }
  const first = phrase.split(' ')[0];
  if (DIRECTIVE_PREFIXES.has(first)) return `When editing \`${pathLabel}\`, ${phrase}.`;
  return `When editing \`${pathLabel}\`, ${(KIND_VERB[kind] ?? 'Fix').toLowerCase()} ${phrase}.`;
}

/**
 * Re-derive the rule text from the signature via the canonical template
 * (architecture.md §3). The only free-form input is the already-validated
 * kebab-case `issue` and `stem`; `kind` comes from the fixed vocabulary, so
 * no task/spec prose can reach the rule body.
 */
export function deriveRuleText({ stem, kind, issue, overrideKill = null, paths, command = null }) {
  validateStem(stem);
  if (!KINDS.includes(kind)) throw new Error(`unknown kind "${kind}"`);
  const phrase = humanize(issue);
  const lessonPaths = (paths ?? []).filter((item) => isRepoRelativePath(item));
  const lessonCommand = normalizedScriptCommand(command);
  const sentence = lessonPaths.length > 0
    ? lessonSentence({ kind, issue, paths: lessonPaths, command: lessonCommand })
    : imperativeSentence(kind, phrase);
  const lines = [`# ${stem}`, ''];
  if (overrideKill !== null) {
    if (typeof overrideKill !== 'string' || !STEM_RE.test(overrideKill)) {
      throw new Error('override: kill target must be kebab-case');
    }
    lines.push(`override: kill ${overrideKill}`, '');
  }
  lines.push(sentence, '');
  lines.push('| When | Do |', '|------|----|');
  lines.push(`| ${phrase} is observed | ${sentence.replace(/\.$/, '').toLowerCase()} |`);
  return `${lines.join('\n')}\n`;
}

function deriveSeedText({ stem, kind, issue, paths, command }) {
  return `glob: always\n\n## Body\n\n${deriveRuleText({ stem, kind, issue, paths, command })}`;
}

/** Read-only `--status` lesson line: `lesson: pending` or `lesson: app/src [lint:js]`. */
export function formatLessonStatus(lesson) {
  if (lesson === null) return 'lesson: pending';
  const pathLabel = lesson.paths.join(', ');
  if (lesson.command) return `lesson: ${pathLabel} [${lesson.command}]`;
  return `lesson: ${pathLabel}`;
}

// --- Guards ------------------------------------------------------------------

function textTokens(text) {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 0);
}

// "do not" / "dont" is the same guard negation as "never"; gap words stay allowed.
function withNeverAlias(tokens) {
  const aliased = [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i] === 'dont') {
      aliased.push('never');
      continue;
    }
    if (tokens[i] === 'do' && tokens[i + 1] === 'not') {
      aliased.push('never');
      i += 1;
      continue;
    }
    aliased.push(tokens[i]);
  }
  return aliased;
}

function containsTokenSequence(haystack, needles) {
  let from = 0;
  for (const needle of needles) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) return false;
    from = idx + 1;
  }
  return needles.length > 0;
}

export function isDenied(text) {
  if (typeof text !== 'string') return false;
  const haystack = textTokens(text);
  const aliased = withNeverAlias(haystack);
  return DENYLIST.some((phrase) => {
    const needles = textTokens(phrase);
    return containsTokenSequence(haystack, needles) || containsTokenSequence(aliased, needles);
  });
}

export function complianceReason(text) {
  if (typeof text !== 'string') return null;
  const match = text.match(COMPLIANCE_RE);
  return match ? `compliance: ${match[0].toLowerCase()}` : null;
}

/**
 * Two-band autonomy (architecture.md OD-1 + §7): auto-apply only additive,
 * low-risk, reversible changes; everything durable/wide/guarded is staged.
 */
export function classifyBand({ denied, compliance, overrideKill, decision, severity, editsExisting }) {
  if (denied) return { verdict: 'reject', reason: 'denylist' };
  if (compliance) return { verdict: 'stage', reason: 'compliance' };
  if (overrideKill) return { verdict: 'stage', reason: 'override: kill' };
  if (decision) return { verdict: 'stage', reason: 'decision' };
  if (severity === 'high') return { verdict: 'stage', reason: 'high severity' };
  if (editsExisting) return { verdict: 'stage', reason: 'edit existing rule' };
  return { verdict: 'auto', reason: 'low-risk additive' };
}

// --- Rule of Three threshold -------------------------------------------------

export function thresholdAction(distinctSlugCount) {
  if (distinctSlugCount >= 3) return { tier: 3, action: 'create' };
  if (distinctSlugCount >= 2) return { tier: 2, action: 'edit' };
  return { tier: 1, action: 'none' };
}

// --- Authoring envelope ------------------------------------------------------

export function evaluateEnvelope({ ruleCount, lineCount, newRuleCount = 0, newLineCount = 0 }) {
  const nextRules = ruleCount + newRuleCount;
  const nextLines = lineCount + newLineCount;
  if (nextRules > MAX_ACTIVE_RULES) {
    return { ok: false, reason: `rule cap: ${nextRules} active rules would exceed ${MAX_ACTIVE_RULES}` };
  }
  if (nextLines > MAX_TOTAL_LINES) {
    return { ok: false, reason: `line cap: ${nextLines} nonempty lines would exceed ${MAX_TOTAL_LINES}` };
  }
  return { ok: true, reason: 'within envelope' };
}

export function countRulesAndLines({ rulesDir, conventionsPath }) {
  let ruleCount = 0;
  let lineCount = 0;
  let names = [];
  try { names = fs.readdirSync(rulesDir); } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
  }
  for (const name of names) {
    if (!name.endsWith('.md')) continue;
    ruleCount += 1;
    try {
      lineCount += countNonEmptyLines(fs.readFileSync(path.join(rulesDir, name), 'utf8'));
    } catch (error) {
      if (!error || error.code !== 'ENOENT') {
        throw new Error(`unreadable rule ${name}: ${error.message}`);
      }
    }
  }
  if (conventionsPath) {
    try {
      lineCount += countNonEmptyLines(fs.readFileSync(conventionsPath, 'utf8'));
    } catch (error) {
      if (!error || error.code !== 'ENOENT') {
        throw new Error(`unreadable conventions: ${error.message}`);
      }
    }
  }
  return { ruleCount, lineCount };
}

// --- Conventions edit --------------------------------------------------------

// Normalize a line for dedup-by-signature: collapse whitespace + lowercase so
// `- Use barrel imports.` and `- use  barrel imports.` compare equal (§5.2).
function normalizeEntryLine(line) {
  return line.trim().replace(/\s+/g, ' ').toLowerCase();
}

// A convention entry is a no-op when an identical line already exists (§5.2
// "a rule can only be edited, never duplicated"). Comparison is normalized.
function conventionsEntryExists(content, entry) {
  const needle = normalizeEntryLine(`- ${entry}`);
  return content.split('\n').some((line) => normalizeEntryLine(line) === needle);
}

export function addConventionsEntry(content, section, entry) {
  const marker = `## ${section}`;
  const idx = content.indexOf(marker);
  if (idx === -1) throw new Error(`conventions.md has no "${section}" section`);
  const headerEnd = idx + marker.length;
  const next = content.indexOf('\n## ', headerEnd);
  const sectionEnd = next === -1 ? content.length : next;
  const body = content.slice(idx, sectionEnd);
  // Horizontal whitespace only: `\s` would consume the newline and glue the
  // next heading onto the new bullet.
  const placeholder = body.match(/^-[ \t]*$/m);
  if (placeholder) {
    return content.slice(0, idx) + body.replace(/^-[ \t]*$/m, `- ${entry}`) + content.slice(sectionEnd);
  }
  return `${content.slice(0, headerEnd)}\n\n- ${entry}${content.slice(headerEnd)}`;
}

export function addedLine(before, after) {
  const prior = new Set(String(before ?? '').split('\n').map((row) => row.trim()).filter((row) => row !== ''));
  const added = String(after ?? '').split('\n').map((row) => row.trim()).filter((row) => row !== '' && !prior.has(row));
  return added.length === 1 ? added[0] : null;
}

export function recurrenceSlugs({ signals, appliedAt }) {
  const appliedMs = Date.parse(appliedAt);
  const bySlug = new Map();
  for (const signal of signals) {
    if (signal.status === 'rejected' || signal.status === 'rolled_back') continue;
    const list = bySlug.get(signal.slug) ?? [];
    list.push(signal);
    bySlug.set(signal.slug, list);
  }
  const recurring = [];
  for (const [slug, rows] of bySlug) {
    const hasAtOrBefore = rows.some((row) => Date.parse(row.at) <= appliedMs);
    if (hasAtOrBefore) continue;
    const hasAfter = rows.some((row) => Date.parse(row.at) > appliedMs);
    if (hasAfter) recurring.push(slug);
  }
  return recurring.sort();
}

function removeTrimmedLineOnce(content, trimmedLine) {
  const lines = content.split('\n');
  let removed = false;
  const next = lines.filter((line) => {
    if (!removed && line.trim() === trimmedLine) {
      removed = true;
      return false;
    }
    return true;
  });
  if (!removed) return null;
  return next.join('\n');
}

function conventionsFileHasTrimmedLine(content, trimmedLine) {
  return content.split('\n').some((line) => line.trim() === trimmedLine);
}

function readSignalsForSignature(signalsPath, signature, canonical) {
  let raw = '';
  try { raw = fs.readFileSync(signalsPath, 'utf8'); } catch (error) {
    if (error && error.code === 'ENOENT') return [];
    throw error;
  }
  const signals = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    let signal;
    try { signal = JSON.parse(trimmed); validateSignal(signal); } catch { continue; }
    let groupSignature;
    try { groupSignature = canonical(signal.signature); } catch { continue; }
    if (groupSignature !== signature) continue;
    signals.push(signal);
  }
  return signals;
}

function latestConventionsAddedBySignature(entries) {
  const bySignature = new Map();
  for (const entry of entries) {
    if (!entry || typeof entry.signature !== 'string') continue;
    if (entry.action === 'conventions-added') {
      bySignature.set(entry.signature, entry);
    } else if (entry.action === 'unloaded') {
      bySignature.delete(entry.signature);
    }
  }
  return bySignature;
}

function tryUnloadOne({
  prior,
  signalsPath,
  conventionsPath,
  ledgerPath,
  now,
  canonical,
  roots,
}) {
  const candidates = [...latestConventionsAddedBySignature(prior).entries()]
    .sort(([a], [b]) => a.localeCompare(b));
  for (const [signature, appliedEntry] of candidates) {
    const line = addedLine(appliedEntry.before, appliedEntry.after);
    if (line === null) continue;
    const target = resolveLedgerTarget(appliedEntry.target, roots);
    const current = readExisting(target);
    if (current === null || !conventionsFileHasTrimmedLine(current, line)) continue;
    const signals = readSignalsForSignature(signalsPath, signature, canonical);
    if (recurrenceSlugs({ signals, appliedAt: appliedEntry.at }).length < 2) continue;
    const after = removeTrimmedLineOnce(current, line);
    if (after === null) continue;
    const entry = {
      signature,
      action: 'unloaded',
      target: appliedEntry.target,
      before: current,
      after,
      at: now(),
      agent: appliedEntry.agent,
      slug: appliedEntry.slug,
    };
    commitWrite({ ledgerPath, target, content: after, entry, roots });
    prior.push(entry);
    markSignalsRolledBack(signature, { signalsPath, canonical });
    return { signature, target: appliedEntry.target };
  }
  return null;
}

// --- Rollback inverse --------------------------------------------------------

export function rollbackInverse(entry, options = {}) {
  if (!entry || typeof entry.target !== 'string' || entry.target.length === 0) {
    throw new Error('rollback entry requires a target');
  }
  const { ledgerPath, lockPath } = options;
  if (typeof ledgerPath !== 'string' || typeof lockPath !== 'string') {
    throw new Error('rollbackInverse requires ledgerPath and lockPath');
  }
  const now = options.now ?? (() => new Date().toISOString());
  const inverse = {
    ...entry,
    action: 'rollback',
    before: entry.after,
    after: entry.before,
    at: now(),
  };
  const roots = resolveRoots(ledgerPath, options);
  const token = acquireLock(lockPath);
  try {
    // An intent left by a killed run is reconciled first: the rollback must
    // not overwrite the intent file and lose the pending change.
    recoverPendingCommit(ledgerPath, roots);
    const target = resolveLedgerTarget(entry.target, roots);
    commitWrite({ ledgerPath, target, content: inverse.after ?? null, entry: inverse, roots });
    return inverse;
  } finally {
    releaseLock(lockPath, token);
  }
}

// --- Engine ------------------------------------------------------------------

function enrichGroups(groups, signalsPath, canonical = (signature) => signature) {
  const bySignature = new Map(
    groups.map((group) => [group.signature, {
      signature: group.signature,
      distinctSlugCount: group.distinctSlugCount,
      slugs: group.slugs,
      count: group.count,
      signals: [],
      severity: 'low',
      severityRank: 0,
      stem: null,
      stems: [],
      target: null,
      targets: [],
      agent: null,
    }]),
  );
  let raw = '';
  try { raw = fs.readFileSync(signalsPath, 'utf8'); } catch (error) {
    if (error && error.code === 'ENOENT') raw = '';
    else throw error;
  }
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    let signal;
    try { signal = JSON.parse(trimmed); validateSignal(signal); } catch { continue; }
    if (signal.status === 'rejected' || signal.status === 'rolled_back') continue;
    let groupSignature;
    try {
      groupSignature = canonical(signal.signature);
    } catch {
      continue;
    }
    const entry = bySignature.get(groupSignature);
    if (!entry) continue;
    entry.signals.push(signal);
    const rank = SEVERITY_RANK[signal.severity] ?? 0;
    if (rank > entry.severityRank) { entry.severity = signal.severity; entry.severityRank = rank; }
    if (signal.stem) {
      entry.stems.push(signal.stem);
    }
    if (signal.target) {
      entry.target = signal.target;
      entry.targets.push(signal.target);
    }
    if (!entry.agent) entry.agent = signal.agent;
  }
  return [...bySignature.values()];
}

function guardSurfaces(group, phrase, ruleText) {
  return [group.signature, phrase, ruleText, ...(group.targets ?? []), ...(group.stems ?? [])];
}

function decide(group, { rootDir, catalogEntry, scriptNames }) {
  const { kind, issue } = parseSignature(group.signature);
  const phrase = humanize(issue);
  const distinctStems = [...new Set(group.stems ?? [])];
  const deniedByStem = distinctStems.some((text) => isDenied(text));
  if (distinctStems.length > 1 && !deniedByStem) {
    throw new Error(`stem collision on "${group.signature}": ${distinctStems.join(', ')}`);
  }
  const stem = validateStem(distinctStems.length === 1 ? distinctStems[0] : issue);
  const lesson = resolveLesson({
    signals: group.signals,
    rootDir,
    catalogEntry,
    scriptNames,
  });
  const paths = lesson?.paths;
  const command = lesson?.command ?? null;
  const ruleText = deriveRuleText({ stem, kind, issue, paths, command });
  const surfaces = guardSurfaces(group, phrase, ruleText);
  const denied = surfaces.some((text) => isDenied(text));
  let compliance = null;
  for (const text of surfaces) {
    compliance = complianceReason(text);
    if (compliance) break;
  }
  const tier = thresholdAction(group.distinctSlugCount);
  const conventionsEntry = lesson
    ? lessonSentence({ kind, issue, paths: lesson.paths, command: lesson.command })
    : null;
  return {
    signature: group.signature,
    kind,
    issue,
    phrase,
    stem,
    tier,
    denied,
    compliance,
    lesson,
    conventionsEntry,
    ruleText,
    seedText: deriveSeedText({ stem, kind, issue, paths, command }),
    severity: group.severity,
    agent: group.agent,
    slug: group.slugs[0] ?? group.signature,
    slugs: group.slugs ?? [],
  };
}

function planConventions(ctx, decision) {
  const target = ctx.conventionsPath;
  const section = KIND_SECTION[decision.kind] ?? 'Patterns';
  const entry = decision.conventionsEntry ?? imperativeSentence(decision.kind, decision.phrase);
  const before = readExisting(target) ?? '';
  if (conventionsEntryExists(before, entry)) {
    return { type: 'skipped', reason: 'dedup: identical entry already present', target };
  }
  let addedLines;
  try {
    addedLines = countNonEmptyLines(addConventionsEntry(before, section, entry)) - countNonEmptyLines(before);
  } catch (error) {
    return {
      type: 'skipped',
      reason: error instanceof Error ? error.message : String(error),
      target,
    };
  }
  const envelope = evaluateEnvelope({
    ruleCount: ctx.envelope.ruleCount,
    lineCount: ctx.envelope.lineCount,
    newLineCount: addedLines,
  });
  if (!envelope.ok) return { type: 'blocked', reason: envelope.reason, action: 'conventions-added' };
  return { type: 'conventions', target, action: 'conventions-added', section, entry };
}

function planSeed(ctx, decision) {
  return {
    type: 'seed',
    target: path.join(ctx.libraryDir, `${decision.stem}.md`),
    action: 'seed-staged',
    content: decision.seedText,
  };
}

function ledgerEntry(decision, action, target, before, after, now) {
  return {
    signature: decision.signature,
    action,
    target,
    before,
    after,
    at: now(),
    agent: decision.agent,
    slug: decision.slug,
    slugs: Array.isArray(decision.slugs) ? [...decision.slugs] : [],
  };
}

function parseLedger(raw) {
  if (!raw) return [];
  const entries = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    try { entries.push(JSON.parse(trimmed)); } catch { /* a bad line is the oracle's insufficient-data case */ }
  }
  return entries;
}

function hasOpenStage(entries, signature) {
  let open = false;
  for (const entry of entries) {
    if (!entry || entry.signature !== signature) continue;
    if (entry.action === 'staged' || entry.action === 'seed-staged') open = true;
    else if (
      entry.action === 'rollback'
      || entry.action === 'conventions-added'
      || entry.action === 'rule-created'
      || entry.action === 'applied'
      || entry.action === 'rejected'
    ) open = false;
  }
  return open;
}

function proposedConventions(ctx, decision) {
  const before = readExisting(ctx.conventionsPath);
  if (before === null) return { before, after: null };
  const section = KIND_SECTION[decision.kind] ?? 'Patterns';
  const bullet = decision.conventionsEntry ?? imperativeSentence(decision.kind, decision.phrase);
  try {
    return { before, after: addConventionsEntry(before, section, bullet) };
  } catch {
    return { before, after: before };
  }
}

function appendStage({ prior, ledgerPath, decision, action, target, before, after, now, staged, reason, roots }) {
  staged.push({ signature: decision.signature, target, reason });
  if (hasOpenStage(prior, decision.signature)) return;
  const entry = ledgerEntry(decision, action, target, before, after, now);
  appendLedgerLine(ledgerPath, entry, roots);
  prior.push(entry);
}

function stageNewRule({ decision, ctx, prior, ledgerPath, now, staged, rulesDir, roots }) {
  const rulePath = path.join(rulesDir, `${decision.stem}.md`);
  const editsExisting = fs.existsSync(rulePath);
  const band = classifyBand({
    denied: false,
    compliance: Boolean(decision.compliance),
    overrideKill: false,
    decision: false,
    severity: decision.severity,
    editsExisting,
  });
  if (editsExisting) {
    appendStage({
      prior,
      ledgerPath,
      decision,
      action: 'staged',
      target: rulePath,
      before: readExisting(rulePath),
      after: decision.ruleText,
      now,
      staged,
      reason: band.reason,
      roots,
    });
    return;
  }
  const seed = planSeed(ctx, decision);
  const existing = readExisting(seed.target);
  if (existing !== null) {
    appendStage({
      prior,
      ledgerPath,
      decision,
      action: 'seed-staged',
      target: seed.target,
      before: existing,
      after: existing,
      now,
      staged,
      reason: 'seed already staged',
      roots,
    });
    return;
  }
  const reason = decision.compliance ?? (band.verdict === 'stage' ? band.reason : 'new rule staged for human promote');
  const entry = ledgerEntry(decision, 'seed-staged', seed.target, null, seed.content, now);
  commitWrite({ ledgerPath, target: seed.target, content: seed.content, entry, roots });
  prior.push(entry);
  staged.push({ signature: decision.signature, target: seed.target, reason });
}

function entrySlugs(entry) {
  const slugs = [];
  if (Array.isArray(entry?.slugs)) {
    for (const slug of entry.slugs) {
      if (typeof slug === 'string' && slug !== '') slugs.push(slug);
    }
  }
  if (slugs.length === 0 && typeof entry?.slug === 'string' && entry.slug !== '') slugs.push(entry.slug);
  return slugs;
}

/**
 * Slugs that already received an auto-apply.
 *
 * Every `conventions-added` row for a signature contributes its slugs: a later
 * row for the same signature must not free the slugs an earlier row spent, or
 * one task could auto-apply twice. A `rollback` row frees exactly the slugs
 * it names; an `unloaded` row frees none (ADR 0001 addendum).
 */
function appliedSlugsFromLedger(entries) {
  const held = new Map();
  for (const entry of entries) {
    if (!entry || typeof entry.signature !== 'string') continue;
    if (entry.action === 'conventions-added') {
      const spent = held.get(entry.signature) ?? new Set();
      for (const slug of entrySlugs(entry)) spent.add(slug);
      held.set(entry.signature, spent);
    } else if (entry.action === 'rollback') {
      const spent = held.get(entry.signature);
      if (!spent) continue;
      for (const slug of entrySlugs(entry)) spent.delete(slug);
    }
  }
  const applied = new Set();
  for (const slugs of held.values()) {
    for (const slug of slugs) applied.add(slug);
  }
  return applied;
}

function hasOpenPendingLesson(entries, signature) {
  let open = false;
  for (const entry of entries) {
    if (!entry || entry.signature !== signature) continue;
    if (entry.action === 'pending-lesson') open = true;
    else if (
      entry.action === 'staged'
      || entry.action === 'seed-staged'
      || entry.action === 'conventions-added'
      || entry.action === 'rollback'
    ) open = false;
  }
  return open;
}

/**
 * Cap count, one auto-apply per contributing task across runs, and every write
 * share one lock. The envelope and the ledger are read again here.
 */
function applyDecisionsUnderLock({
  decisions,
  visiblePending,
  rulesDir,
  libraryDir,
  conventionsPath,
  ledgerPath,
  lockPath,
  signalsPath,
  now,
  canonical,
  rootDir,
  roots,
}) {
  const token = acquireLock(lockPath);
  try {
    const recovery = recoverPendingCommit(ledgerPath, roots);
    let envelope = countRulesAndLines({ rulesDir, conventionsPath });
    const prior = parseLedger(readExisting(ledgerPath) ?? '');
    const ctx = { rulesDir, libraryDir, conventionsPath, envelope };
    const applied = [];
    const staged = [];
    const skipped = [];
    const unloaded = [];
    const errors = [];
    if (recovery?.recovered === 'conflict') {
      errors.push({
        signature: recovery.entry?.signature ?? 'commit',
        reason: 'commit intent matches neither the previous nor the written file',
      });
    }
    const appliedSlugs = appliedSlugsFromLedger(prior);

    for (const item of visiblePending) {
      if (hasOpenPendingLesson(prior, item.decision.signature)) {
        skipped.push({ signature: item.decision.signature, reason: 'pending-lesson' });
        continue;
      }
      const entry = {
        signature: item.decision.signature,
        action: 'pending-lesson',
        target: null,
        before: null,
        after: null,
        at: now(),
        agent: item.decision.agent,
        slug: item.decision.slug,
        slugs: Array.isArray(item.decision.slugs) ? [...item.decision.slugs] : [],
        reason: item.reason,
      };
      appendLedgerLine(ledgerPath, entry, roots);
      prior.push(entry);
      staged.push({
        signature: item.decision.signature,
        target: null,
        reason: `pending-lesson: ${item.reason}`,
      });
    }

    const unloadedOne = tryUnloadOne({
      prior,
      signalsPath,
      conventionsPath,
      ledgerPath,
      now,
      canonical,
      roots,
    });
    let decisionsToApply = decisions;
    if (unloadedOne) {
      unloaded.push(unloadedOne);
      envelope = countRulesAndLines({ rulesDir, conventionsPath });
      ctx.envelope = envelope;
      decisionsToApply = decisions.filter((item) => item.signature !== unloadedOne.signature);
    }

    for (const decision of decisionsToApply) {
      if (decision.tier.action === 'create') {
        stageNewRule({ decision, ctx, prior, ledgerPath, now, staged, rulesDir, roots });
        envelope = countRulesAndLines({ rulesDir, conventionsPath });
        ctx.envelope = envelope;
        continue;
      }
      if (decision.tier.action !== 'edit') continue;

      const band = classifyBand({
        denied: false,
        compliance: Boolean(decision.compliance),
        overrideKill: false,
        decision: false,
        severity: decision.severity,
        editsExisting: false,
      });
      if (band.verdict === 'stage') {
        const proposed = proposedConventions(ctx, decision);
        appendStage({
          prior,
          ledgerPath,
          decision,
          action: 'staged',
          target: conventionsPath,
          before: proposed.before,
          after: proposed.after,
          now,
          staged,
          reason: decision.compliance ?? band.reason,
          roots,
        });
        continue;
      }

      const plan = planConventions(ctx, decision);
      if (plan.type === 'skipped') {
        skipped.push({ signature: decision.signature, target: plan.target, reason: plan.reason });
        continue;
      }
      if (plan.type === 'blocked') {
        const proposed = proposedConventions(ctx, decision);
        appendStage({
          prior,
          ledgerPath,
          decision,
          action: 'staged',
          target: plan.target,
          before: proposed.before,
          after: proposed.after,
          now,
          staged,
          reason: plan.reason,
          roots,
        });
        continue;
      }
      const decisionSlugs = Array.isArray(decision.slugs) ? decision.slugs : [];
      // No contributing slug means no evidence of which task spends the cap:
      // fail closed and stage instead of guessing.
      const capped = decisionSlugs.length === 0
        || decisionSlugs.some((slug) => appliedSlugs.has(slug));
      if (capped) {
        const proposed = proposedConventions(ctx, decision);
        appendStage({
          prior,
          ledgerPath,
          decision,
          action: 'staged',
          target: plan.target,
          before: proposed.before,
          after: proposed.after,
          now,
          staged,
          reason: decisionSlugs.length === 0
            ? 'rate limit: no contributing slug to spend'
            : 'rate limit: ≤1 applied rule per task',
          roots,
        });
        continue;
      }

      const before = readExisting(plan.target);
      const after = addConventionsEntry(before ?? '', plan.section, plan.entry);
      const entry = ledgerEntry(decision, plan.action, plan.target, before, after, now);
      commitWrite({ ledgerPath, target: plan.target, content: after, entry, roots });
      prior.push(entry);
      for (const slug of decisionSlugs) appliedSlugs.add(slug);
      applied.push({ signature: decision.signature, target: plan.target });
      envelope = countRulesAndLines({ rulesDir, conventionsPath });
      ctx.envelope = envelope;
    }

    for (const item of applied) {
      try {
        markSignalsApplied(item.signature, { signalsPath, canonical });
      } catch (error) {
        errors.push({
          signature: item.signature,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return { applied, staged, skipped, unloaded, envelope, errors };
  } finally {
    releaseLock(lockPath, token);
  }
}

/**
 * Run the improver. Guard decisions are read-only; the cap, the one-apply
 * check, and the writes run together under the lock.
 */
export function runImprover(options = {}) {
  const baseDir = options.baseDir ?? path.join(process.cwd(), '.ai.local');
  const signalsPath = options.signalsPath ?? path.join(baseDir, 'signals.jsonl');
  const rulesDir = options.rulesDir ?? path.join(baseDir, 'rules');
  const libraryDir = options.libraryDir ?? path.join(baseDir, 'rules-library');
  const conventionsPath = options.conventionsPath ?? path.join(baseDir, 'conventions.md');
  const ledgerPath = options.ledgerPath ?? path.join(baseDir, 'rule-changes.jsonl');
  const lockPath = options.lockPath ?? path.join(baseDir, '.rules.lock');
  // Two roots: the project root owns lesson paths and file I/O; the repo root
  // owns the ledger's portable `target`. A nested overlay has both.
  const roots = resolveRoots(ledgerPath, options);
  const rootDir = roots.project;
  const aliasPath = options.aliasPath ?? path.join(baseDir, 'signature-aliases.json');
  const catalogPath = options.catalogPath ?? path.join(baseDir, 'signature-catalog.json');
  const now = options.now ?? (() => new Date().toISOString());

  const errors = [];
  const aliasLoad = loadAliasMap(aliasPath);
  if (aliasLoad.error) {
    errors.push({ signature: 'signature-aliases', reason: aliasLoad.error });
  }
  const canonical = (signature) => canonicalSignature(signature, aliasLoad.aliases);

  const grouped = groupSignatures({ signalsPath, canonical });
  errors.push(...grouped.errors);

  const catalogLoad = loadCatalog(catalogPath);
  if (catalogLoad.error) {
    errors.push({ signature: 'signature-catalog', reason: catalogLoad.error });
  }
  const catalog = catalogLoad.entries;
  const scriptReport = collectScriptReport(rootDir);
  for (const reason of scriptReport.errors) {
    errors.push({ signature: 'package-scripts', reason });
  }
  const scriptNames = scriptReport.names;

  const rejected = [];
  const decisions = [];
  const skipped = [];
  const visiblePending = [];

  for (const group of enrichGroups(grouped.groups, signalsPath, canonical)) {
    if (group.distinctSlugCount < 2) continue;
    let decision;
    try {
      decision = decide(group, {
        rootDir,
        catalogEntry: catalog[group.signature] ?? null,
        scriptNames,
      });
    } catch (error) {
      // A malformed/inconsistent signal (e.g. signature↔stem mismatch) must be
      // skipped + reported, never abort the whole loop (§5.2 robustness).
      errors.push({
        signature: group.signature,
        reason: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
    if (decision.denied) {
      rejected.push({ signature: decision.signature, reason: 'denylist' });
      continue;
    }
    if (decision.lesson === null) {
      const band = classifyBand({
        denied: false,
        compliance: Boolean(decision.compliance),
        overrideKill: false,
        decision: false,
        severity: decision.severity,
        editsExisting: false,
      });
      if (band.verdict === 'stage') visiblePending.push({ decision, reason: band.reason });
      else skipped.push({ signature: decision.signature, reason: 'pending-lesson' });
      continue;
    }
    decisions.push(decision);
  }

  let applied = [];
  let staged = [];
  let applySkipped = [];
  let unloaded = [];
  let applyErrors = [];
  let envelope = { ruleCount: 0, lineCount: 0 };
  try {
    ({ applied, staged, skipped: applySkipped, unloaded, envelope, errors: applyErrors } = applyDecisionsUnderLock({
      decisions,
      visiblePending,
      rulesDir,
      libraryDir,
      conventionsPath,
      ledgerPath,
      lockPath,
      signalsPath,
      now,
      canonical,
      rootDir,
      roots,
    }));
    errors.push(...applyErrors);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    if (!reason.startsWith('unreadable rule') && !reason.startsWith('unreadable conventions')) throw error;
    errors.push({ signature: 'envelope', reason });
  }

  const allSkipped = [...skipped, ...applySkipped];

  return {
    applied,
    staged,
    skipped: allSkipped,
    unloaded,
    rejected,
    errors,
    envelope,
    report: renderReport({
      applied,
      staged,
      skipped: allSkipped,
      unloaded,
      rejected,
      errors,
      envelope,
      rootDir,
      roots,
    }),
  };
}

function renderTarget(target, roots) {
  if (target == null) return '(no file)';
  if (typeof target !== 'string') return String(target);
  try {
    return toLedgerTarget(target, roots.repo);
  } catch {
    return target;
  }
}

function appendSkipGroup(lines, items, heading) {
  if (items.length === 0) return;
  lines.push('', heading);
  for (const item of items) lines.push(`  - ${item.signature} (${item.reason})`);
}

function renderReport({ applied, staged, skipped, rejected, unloaded = [], errors, envelope, roots }) {
  const lines = [
    'Self-learning rule improver',
    `envelope: ${envelope.ruleCount}/${MAX_ACTIVE_RULES} rules, ${envelope.lineCount}/${MAX_TOTAL_LINES} lines`,
    '',
    `applied (${applied.length}) — auto, low-risk, reversible`,
  ];
  for (const item of applied) lines.push(`  - ${item.signature} → ${renderTarget(item.target, roots)}`);
  lines.push('', `staged (${staged.length}) — human promote`);
  for (const item of staged) lines.push(`  - ${item.signature} → ${renderTarget(item.target, roots)} (${item.reason})`);
  if (unloaded.length > 0) {
    lines.push('', `unloaded (${unloaded.length}) — lesson removed`);
    for (const item of unloaded) lines.push(`  - ${item.signature} → ${renderTarget(item.target, roots)}`);
  }
  const pending = skipped.filter((item) => item.reason === 'pending-lesson');
  const deduped = skipped.filter((item) => item.reason !== 'pending-lesson' && String(item.reason).startsWith('dedup'));
  const otherSkipped = skipped.filter((item) => item.reason !== 'pending-lesson' && !String(item.reason).startsWith('dedup'));
  appendSkipGroup(lines, pending, `skipped (${pending.length}) — pending lesson`);
  appendSkipGroup(lines, deduped, `skipped (${deduped.length}) — dedup no-op`);
  appendSkipGroup(lines, otherSkipped, `skipped (${otherSkipped.length}) — not applied`);
  lines.push('', `rejected (${rejected.length}) — denylist`);
  for (const item of rejected) lines.push(`  - ${item.signature} (${item.reason})`);
  if (errors.length > 0) {
    lines.push('', `errors (${errors.length})`);
    for (const error of errors) {
      const where = error.line != null ? `line ${error.line}` : (error.signature ?? 'unknown');
      lines.push(`  - ${where}: ${error.reason}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

// CLI entry: run directly (node rule-improver.mjs) and print the report.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(runImprover().report);
}
