#!/usr/bin/env node
// Shared preset hook. Edit this file only; `yarn fix:generated` copies it into every stack.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PACKAGE_NAME = '@bonesofspring/ai-rules';
export const REGISTRY_URL = 'https://registry.npmjs.org/@bonesofspring/ai-rules/latest';
export const CACHE_TTL_MS = 60 * 60 * 1000;
export const TOOL_ROOTS = ['.cursor', '.claude', '.mavis', '.opencode'];

const RELEASE_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export function isReleaseVersion(value) {
  return typeof value === 'string' && RELEASE_VERSION.test(value);
}

function versionParts(value) {
  const core = String(value).trim().replace(/^v/, '').split('-')[0];
  const parts = core.split('.').map((part) => {
    const parsed = Number.parseInt(part, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  });
  while (parts.length < 3) parts.push(0);
  return parts.slice(0, 3);
}

/** Negative when `left` is older than `right`. */
export function compareVersions(left, right) {
  const a = versionParts(left);
  const b = versionParts(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] < b[index] ? -1 : 1;
  }
  return 0;
}

export function readInstalls(root) {
  const installs = [];
  for (const tool of TOOL_ROOTS) {
    const file = path.join(root, tool, '.ai-rules-install.json');
    if (!fs.existsSync(file)) continue;
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== 'object') continue;
    const version = typeof parsed.packageVersion === 'string' ? parsed.packageVersion.trim() : '';
    installs.push({ tool, version: version || null });
  }
  return installs;
}

function formatInstalled(installs) {
  const byVersion = new Map();
  for (const item of installs) {
    const label = item.version ?? 'not recorded';
    const tools = byVersion.get(label) ?? [];
    tools.push(item.tool);
    byVersion.set(label, tools);
  }
  return [...byVersion.entries()]
    .map(([version, tools]) => `${version} (${tools.join(', ')})`)
    .join('; ');
}

export function buildNotice(installs, latest) {
  if (!isReleaseVersion(latest) || installs.length === 0) return '';
  const behind = installs.filter(
    (item) => item.version === null || compareVersions(item.version, latest) < 0,
  );
  if (behind.length === 0) return '';
  return [
    `Preset update available for ${PACKAGE_NAME}.`,
    `Installed: ${formatInstalled(behind)}. Latest: ${latest}.`,
    'The first block of the reply is only this notice, before any task text.',
    'Use a level-2 heading and one markdown blockquote. Then a blank line. Then the task answer.',
    'Do not fold the notice into the task text.',
    "Write the heading and blockquote in the user's native language. Bold both versions. Ask them to run /update.",
    'Do not run the update unless they ask.',
    'Shape:',
    '## Preset update',
    '',
    `> Installed \`${PACKAGE_NAME}\` **<installed>**. Latest **${latest}**. Run \`/update\`.`,
  ].join('\n');
}

export function formatOutput(notice, format) {
  if (format === 'cursor') {
    return notice ? `${JSON.stringify({ additional_context: notice })}\n` : '{}\n';
  }
  if (format === 'claude') {
    return notice
      ? `${JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'SessionStart',
            additionalContext: notice,
          },
          additional_context: notice,
        })}\n`
      : '{}\n';
  }
  return notice ? `${notice}\n` : '';
}

function cacheFile(root, tmp) {
  let resolved = path.resolve(root);
  try {
    resolved = fs.realpathSync(resolved);
  } catch {
    // Keep the unresolved path when the directory is not on disk yet.
  }
  const key = crypto.createHash('sha256').update(resolved).digest('hex').slice(0, 16);
  return path.join(tmp, 'ai-rules-update-check', key, 'latest.json');
}

export async function resolveLatest({
  root,
  now = Date.now(),
  fetchLatest,
  tmp = os.tmpdir(),
  ttl = CACHE_TTL_MS,
}) {
  const file = cacheFile(root, tmp);
  try {
    const cached = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (
      isReleaseVersion(cached.version) &&
      typeof cached.checkedAt === 'number' &&
      now - cached.checkedAt < ttl
    ) {
      return cached.version;
    }
  } catch {
    // Missing or unreadable cache is a miss.
  }
  const version = await fetchLatest();
  if (!isReleaseVersion(version)) {
    throw new Error('registry version missing');
  }
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify({ version, checkedAt: now })}\n`);
  } catch {
    // The check still returns the version when the cache directory is not writable.
  }
  return version;
}

export async function fetchRegistryLatest(url = REGISTRY_URL, timeoutMs = 2500) {
  const response = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': 'ai-rules-update-check' },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'follow',
  });
  if (!response.ok) {
    throw new Error(`registry status ${response.status}`);
  }
  const body = await response.json();
  if (!isReleaseVersion(body?.version)) {
    throw new Error('registry version missing');
  }
  return body.version;
}

export function parseFormat(argv) {
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--format') {
      const next = argv[index + 1];
      if (next === 'cursor' || next === 'claude' || next === 'text') return next;
    } else if (arg.startsWith('--format=')) {
      const value = arg.slice('--format='.length);
      if (value === 'cursor' || value === 'claude' || value === 'text') return value;
    }
  }
  return 'text';
}

export function projectRoot() {
  const fromEnv = process.env.CURSOR_PROJECT_DIR || process.env.CLAUDE_PROJECT_DIR;
  if (fromEnv) return path.resolve(fromEnv);
  return process.cwd();
}

export async function runCheck({
  root,
  format = 'text',
  now,
  fetchLatest,
  tmp,
  ttl,
}) {
  try {
    const installs = readInstalls(root);
    if (installs.length === 0) return formatOutput('', format);
    const latest = await resolveLatest({ root, now, fetchLatest, tmp, ttl });
    return formatOutput(buildNotice(installs, latest), format);
  } catch {
    return formatOutput('', format);
  }
}

async function main() {
  const format = parseFormat(process.argv.slice(2));
  const text = await runCheck({
    root: projectRoot(),
    format,
    fetchLatest: () => fetchRegistryLatest(),
  });
  process.stdout.write(text);
}

const isDirect =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirect) {
  main()
    .then(() => {
      process.exitCode = 0;
    })
    .catch(() => {
      const format = parseFormat(process.argv.slice(2));
      process.stdout.write(format === 'text' ? '' : '{}\n');
      process.exitCode = 0;
    });
}
