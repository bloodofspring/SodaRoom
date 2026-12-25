#!/usr/bin/env node
/**
 * List `.ai.local` overlays for a repo path set.
 *
 * With paths, each path gets the ancestor chain from the repo root to that
 * path (root overlay applies everywhere; a nested overlay applies only under
 * its directory). The same rule file name on one chain: the deeper file wins.
 * With no paths, print every overlay prefix and do not merge siblings.
 *
 * `--record <slug>` updates `.ai.local/team/tasks/<slug>/overlay-scope.json`
 * only when that task directory already exists.
 *
 *   node list-ai-local.mjs [--root dir] [--format text|cursor|claude] [--record slug] [paths...]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const OUTPUT_CAP = 4096;
export const PRUNE = new Set(['node_modules', '.git', 'dist', 'vendor', '.yarn']);

const posix = (value) => value.split(path.sep).join('/');

const isRealDirectory = (target) => {
  try {
    return fs.lstatSync(target).isDirectory();
  } catch {
    return false;
  }
};

const insideRoot = (root, abs) => {
  const relative = path.relative(root, abs);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

const overlayRel = (dirRel) => (dirRel === '' || dirRel === '.' ? '.ai.local' : `${dirRel}/.ai.local`);

export const listRuleNames = (root, rel) => {
  const rulesDir = path.join(root, rel, 'rules');
  if (!isRealDirectory(rulesDir)) return [];
  return fs
    .readdirSync(rulesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name.slice(0, -3))
    .sort();
};

const hasConventions = (root, rel) => {
  const file = path.join(root, rel, 'conventions.md');
  try {
    return fs.lstatSync(file).isFile();
  } catch {
    return false;
  }
};

export const discoverOverlayRels = (root) => {
  const found = [];
  const walk = (dirRel) => {
    const abs = dirRel === '' ? root : path.join(root, dirRel);
    if (!isRealDirectory(abs)) return;
    const base = path.basename(abs);
    if (dirRel !== '' && PRUNE.has(base)) return;
    const rel = overlayRel(dirRel);
    if (isRealDirectory(path.join(root, rel))) found.push(rel);
    let entries = [];
    try {
      entries = fs.readdirSync(abs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name === '.ai.local' || PRUNE.has(entry.name)) continue;
      const child = dirRel === '' ? entry.name : `${dirRel}/${entry.name}`;
      walk(child);
    }
  };
  walk('');
  return found.sort();
};

export const chainForPath = (root, inputPath) => {
  if (typeof inputPath !== 'string' || inputPath.trim() === '') return null;
  const abs = path.resolve(root, inputPath);
  if (!insideRoot(root, abs)) return null;
  let relative = posix(path.relative(root, abs));
  if (relative === '') relative = '.';
  let cursor = isRealDirectory(abs) ? abs : path.dirname(abs);
  const dirs = [];
  while (insideRoot(root, cursor)) {
    dirs.push(cursor);
    if (path.resolve(cursor) === path.resolve(root)) break;
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  const overlays = [];
  for (const dir of dirs.reverse()) {
    const dirRel = posix(path.relative(root, dir));
    const rel = overlayRel(dirRel);
    if (isRealDirectory(path.join(root, rel))) overlays.push(rel);
  }
  return { for: relative, overlays };
};

const winningFiles = (root, overlays) => {
  const byName = new Map();
  const read = [];
  const shadowed = [];
  let language = null;
  for (const rel of overlays) {
    if (hasConventions(root, rel)) {
      language = `${rel}/conventions.md`;
      read.push(language);
    }
    for (const name of listRuleNames(root, rel)) {
      const file = `${rel}/rules/${name}.md`;
      const previous = byName.get(name);
      if (previous) shadowed.push({ name, loser: previous, winner: file });
      byName.set(name, file);
    }
  }
  const rules = [...byName.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  for (const [, file] of rules) read.push(file);
  shadowed.sort((a, b) => a.name.localeCompare(b.name));
  return { read, shadowed, language, rules };
};

const chainBlock = (root, chain) => {
  const lines = [`chain: ${chain.for}`];
  for (const rel of chain.overlays) {
    const names = listRuleNames(root, rel);
    lines.push(`${rel} rules=${names.length > 0 ? names.join(',') : '-'} conventions=${hasConventions(root, rel) ? 'yes' : 'no'}`);
  }
  const { read, shadowed, language } = winningFiles(root, chain.overlays);
  if (language) lines.push(`language: ${language}`);
  if (shadowed.length > 0) {
    lines.push('shadowed:');
    for (const item of shadowed) lines.push(`${item.name} ${item.loser} loses to ${item.winner}`);
  }
  return { for: chain.for, lines, read, overlays: chain.overlays };
};

export const renderReport = (root, inputs) => {
  const paths = inputs.filter((item) => typeof item === 'string' && item.trim() !== '');
  if (paths.length === 0) {
    const overlays = discoverOverlayRels(root);
    const lines = [`overlays=${overlays.length}`, 'index:'];
    for (const rel of overlays) {
      const names = listRuleNames(root, rel);
      lines.push(`${rel} rules=${names.length > 0 ? names.join(',') : '-'} conventions=${hasConventions(root, rel) ? 'yes' : 'no'}`);
    }
    if (overlays.length === 0) return { text: 'overlays=0', chains: [], read: [] };
    return { text: lines.join('\n'), chains: [], read: [] };
  }
  const blocks = [];
  const overlaySet = new Set();
  const read = [];
  for (const input of paths) {
    const chain = chainForPath(root, input);
    if (!chain || chain.overlays.length === 0) continue;
    const block = chainBlock(root, chain);
    blocks.push(block);
    for (const rel of block.overlays) overlaySet.add(rel);
    for (const file of block.read) read.push(file);
  }
  if (blocks.length === 0) return { text: 'overlays=0', chains: [], read: [] };
  const lines = [`overlays=${overlaySet.size}`, ...blocks.flatMap((block) => block.lines)];
  return {
    text: lines.join('\n'),
    chains: blocks.map((block) => ({ for: block.for, overlays: block.overlays })),
    read,
  };
};

const emptyScope = () => ({ paths: [], chains: [], read: [] });

const readScope = (file) => {
  if (!isRealDirectory(path.dirname(file)) || !fs.existsSync(file)) return emptyScope();
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      paths: Array.isArray(parsed.paths) ? parsed.paths.filter((item) => typeof item === 'string') : [],
      chains: Array.isArray(parsed.chains) ? parsed.chains : [],
      read: Array.isArray(parsed.read) ? parsed.read.filter((item) => typeof item === 'string') : [],
    };
  } catch {
    return emptyScope();
  }
};

export const recordScope = (root, slug, inputs) => {
  const paths = inputs.filter((item) => typeof item === 'string' && item.trim() !== '');
  if (!slug || paths.length === 0) return { status: 'skipped', newFiles: [], newOverlays: [] };
  if (!/^[\w.-]+$/.test(slug) || slug.includes('..')) {
    return { status: 'skipped', newFiles: [], newOverlays: [] };
  }
  const taskDir = path.join(root, '.ai.local', 'team', 'tasks', slug);
  if (!isRealDirectory(taskDir)) return { status: 'skipped', newFiles: [], newOverlays: [] };

  const previous = readScope(path.join(taskDir, 'overlay-scope.json'));
  const knownOverlays = new Set(previous.chains.flatMap((chain) => chain.overlays || []));
  const knownRead = new Set(previous.read);
  const merged = [...previous.paths];
  for (const input of paths) {
    const chain = chainForPath(root, input);
    if (!chain) continue;
    if (!merged.includes(chain.for)) merged.push(chain.for);
  }
  const chains = merged.map((item) => chainForPath(root, item)).filter(Boolean);
  const readSet = new Set();
  for (const chain of chains) {
    for (const file of winningFiles(root, chain.overlays).read) readSet.add(file);
  }
  const read = [...readSet].sort();
  const body = { paths: merged, chains, read };
  fs.writeFileSync(path.join(taskDir, 'overlay-scope.json'), `${JSON.stringify(body, null, 2)}\n`);

  const current = paths.map((item) => chainForPath(root, item)).filter(Boolean);
  const newFiles = [];
  const newOverlays = [];
  for (const chain of current) {
    for (const rel of chain.overlays) {
      if (!knownOverlays.has(rel) && !newOverlays.includes(rel)) newOverlays.push(rel);
    }
    for (const file of winningFiles(root, chain.overlays).read) {
      if (!knownRead.has(file) && !newFiles.includes(file)) newFiles.push(file);
    }
  }
  if (newOverlays.length > 0) {
    const date = new Date().toISOString().slice(0, 10);
    const events = newOverlays.map((rel) => `event: overlay-scope + ${rel}`).join('\n');
    fs.appendFileSync(path.join(taskDir, '.memlog.md'), `\n## ${date}\n${events}\n`);
  }
  return { status: 'recorded', newFiles, newOverlays };
};

export const formatOutput = (text, format) => {
  if (format === 'cursor') return `${JSON.stringify({ additional_context: text })}\n`;
  if (format === 'claude') {
    return `${JSON.stringify({
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text },
      additional_context: text,
    })}\n`;
  }
  return `${text}\n`;
};

export const runList = ({ root, format = 'text', record = '', paths = [], cap = OUTPUT_CAP }) => {
  const report = renderReport(root, paths);
  let text = report.text;
  if (record) {
    const recorded = recordScope(root, record, paths);
    if (recorded.status === 'recorded' && recorded.newFiles.length > 0) {
      text = `${text}\nnew:\n${recorded.newFiles.join('\n')}`;
    }
    if (recorded.status === 'skipped') text = `${text}\nrecord=skipped`;
  }
  if (text.length > cap) text = 'overlays=truncated\nindex truncated, re-run with paths';
  return formatOutput(text, format);
};

export const parseArgs = (argv) => {
  let root = process.cwd();
  let format = 'text';
  let record = '';
  const paths = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root') {
      root = path.resolve(argv[i + 1] || root);
      i += 1;
    } else if (arg.startsWith('--root=')) {
      root = path.resolve(arg.slice('--root='.length));
    } else if (arg === '--format') {
      format = argv[i + 1] || format;
      i += 1;
    } else if (arg.startsWith('--format=')) {
      format = arg.slice('--format='.length);
    } else if (arg === '--record') {
      record = argv[i + 1] || '';
      i += 1;
    } else if (arg.startsWith('--record=')) {
      record = arg.slice('--record='.length);
    } else if (!arg.startsWith('--')) {
      paths.push(arg);
    }
  }
  if (!['text', 'cursor', 'claude'].includes(format)) format = 'text';
  return { root, format, record, paths };
};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  process.stdout.write(runList(args));
}
