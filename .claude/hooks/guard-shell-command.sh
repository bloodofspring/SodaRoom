#!/usr/bin/env bash
# Lightweight shell guard for Claude projects using this preset.

set -euo pipefail

input=$(cat)

INPUT="$input" node <<'NODE'
const fs = require('fs');

const raw = process.env.INPUT || '';
let event;
try {
  event = JSON.parse(raw);
} catch {
  process.stdout.write('{ "permission": "allow" }');
  process.exit(0);
}

const claudePreTool = event.hook_event_name === 'PreToolUse';
const command = String(
  event.command
  || (event.input && event.input.command)
  || (event.tool_input && event.tool_input.command)
  || '',
);

function out(permission, userMessage) {
  if (claudePreTool) {
    const decision = permission === 'ask' || permission === 'deny' ? permission : 'allow';
    const hookSpecificOutput = {
      hookEventName: 'PreToolUse',
      permissionDecision: decision,
    };
    if (userMessage && decision !== 'allow') {
      hookSpecificOutput.permissionDecisionReason = userMessage;
    }
    process.stdout.write(JSON.stringify({ hookSpecificOutput }));
    return;
  }
  if (!userMessage) {
    process.stdout.write('{ "permission": "allow" }');
    return;
  }
  process.stdout.write(JSON.stringify({
    permission,
    user_message: userMessage,
    agent_message: userMessage,
  }));
}

if (!command.trim()) {
  out('allow');
  process.exit(0);
}

const dangerousGit = /\bgit\s+(reset\s+--hard|clean\s+-[^\n]*f|push\s+--force|push\s+-f|checkout\s+--\s+)/;
if (dangerousGit.test(command)) {
  out(
    'ask',
    'This command looks destructive for git state. Review it before continuing.',
    'A project hook flagged a destructive git command. Ask the user before running it.',
  );
  process.exit(0);
}

const managerByFile = [
  ['yarn.lock', 'yarn'],
  ['pnpm-lock.yaml', 'pnpm'],
  ['package-lock.json', 'npm'],
].find(([file]) => fs.existsSync(file));

let expected = managerByFile?.[1];
if (!expected && fs.existsSync('package.json')) {
  try {
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    const pm = typeof pkg.packageManager === 'string' ? pkg.packageManager : '';
    expected = pm.split('@')[0] || undefined;
  } catch {
    // Ignore invalid package.json in the hook; the agent can diagnose it later.
  }
}

if (!expected) {
  out('allow');
  process.exit(0);
}

const used = command.match(/(^|[;&|]\s*)(npm|yarn|pnpm)\s+/)?.[2];
if (used && used !== expected) {
  out(
    'ask',
    `This repository appears to use ${expected}, but the command uses ${used}. Confirm before continuing.`,
    `Use ${expected} for package scripts and installs unless the user explicitly approves ${used}.`,
  );
  process.exit(0);
}

out('allow');
NODE
