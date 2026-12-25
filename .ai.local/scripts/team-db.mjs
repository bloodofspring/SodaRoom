/**
 * CLI surface for the `.ai.local/team` SQLite projection.
 *
 * Commands:
 *   init  [--root <team-dir>] [--rebuild]        create or migrate the database
 *   check [--root <team-dir>]                    report schema, fingerprint, integrity
 *   sync  [--root <team-dir>] [--slug <slug>] [--quiet] [--json]
 *         [--maintain] [--prune] [--vacuum] [--rebuild | --no-rebuild]
 *         [--deadline-ms <n>]                    project files into the database
 *   migrate-tasks [--root <team-dir>] [--quiet] [--json]
 *         [--rebuild | --no-rebuild]             create or reconcile the database
 *   serve [--root <team-dir>] [--host <addr>] [--port <n>] [--allow-remote]
 *         [--open]                              read-only API + dashboard
 *
 * Exit codes: 0 ok, 1 at least one task failed or a migration checksum drifted,
 * 2 database-level failure, 3 usage, 4 deadline or busy.
 *
 * A runtime without `node:sqlite` prints one line and stays file-only:
 * `init`/`sync`/`migrate-tasks` exit 0 without creating a database, `check` exits 1.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { spawn } from 'node:child_process';

import {
  DB_FILE,
  DEFAULT_TEAM_ROOT,
  INDEX_UNAVAILABLE_LINE,
  TeamDbError,
  checkTeamDb,
  describeHandle,
  integrityCheck,
  isKillSwitchSet,
  isSqliteAvailable,
  openTeamDb,
  teamDbFail,
} from './team-db-schema.mjs';
import { describeSyncResult, syncProjection } from './team-db-project.mjs';

const USAGE = `usage:
  team-db.mjs init  [--root <team-dir>] [--rebuild]
  team-db.mjs check [--root <team-dir>]
  team-db.mjs sync  [--root <team-dir>] [--slug <slug>] [--quiet] [--json]
                    [--maintain] [--prune] [--vacuum] [--rebuild | --no-rebuild]
                    [--deadline-ms <n>]
  team-db.mjs migrate-tasks [--root <team-dir>] [--quiet] [--json]
                    [--rebuild | --no-rebuild]
  team-db.mjs serve [--root <team-dir>] [--host <addr>] [--port <n>]
                    [--allow-remote] [--open]`;

const VALUE_FLAGS = new Set(['root', 'slug', 'deadline-ms', 'host', 'port']);
const BOOLEAN_FLAGS = new Set(['quiet', 'json', 'maintain', 'prune', 'vacuum', 'rebuild', 'no-rebuild', 'allow-remote', 'open']);
const COMMANDS = new Set(['init', 'check', 'sync', 'migrate-tasks', 'serve']);
const ALLOWED_FLAGS = {
  init: new Set(['root', 'rebuild']),
  check: new Set(['root']),
  sync: new Set(['root', 'slug', 'quiet', 'json', 'maintain', 'prune', 'vacuum', 'rebuild', 'no-rebuild', 'deadline-ms']),
  'migrate-tasks': new Set(['root', 'quiet', 'json', 'rebuild', 'no-rebuild']),
  serve: new Set(['root', 'host', 'port', 'allow-remote', 'open']),
};

const parseArgs = (argv) => {
  const [command, ...rest] = argv;
  if (command === undefined || command === '--help' || command === 'help') return { command: 'help', flags: {} };
  if (!COMMANDS.has(command)) teamDbFail('E_USAGE', `unknown command "${command}"\n${USAGE}`, 3);
  const flags = {};
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (!token.startsWith('--')) teamDbFail('E_USAGE', `unexpected argument "${token}"`, 3);
    const [name, inline] = token.slice(2).split('=');
    if (VALUE_FLAGS.has(name)) {
      if (inline !== undefined) {
        flags[name] = inline;
        continue;
      }
      const next = rest[index + 1];
      if (next === undefined || next.startsWith('--')) {
        teamDbFail('E_USAGE', `flag --${name} needs a value`, 3);
      }
      flags[name] = next;
      index += 1;
      continue;
    }
    if (BOOLEAN_FLAGS.has(name)) {
      if (inline !== undefined) teamDbFail('E_USAGE', `flag --${name} does not take a value`, 3);
      flags[name] = true;
      continue;
    }
    teamDbFail('E_USAGE', `unknown flag --${name}`, 3);
  }
  for (const name of Object.keys(flags)) {
    if (!ALLOWED_FLAGS[command].has(name)) teamDbFail('E_USAGE', `flag --${name} does not apply to ${command}`, 3);
  }
  return { command, flags };
};

const teamRootFrom = (flags) => (flags.root ? path.resolve(flags.root) : DEFAULT_TEAM_ROOT);

const unavailableLine = () => process.stderr.write(`${INDEX_UNAVAILABLE_LINE}\n`);

const disabledLine = () => process.stderr.write('team-db: disabled by AI_RULES_TEAM_DB_DISABLE\n');

const cannotProject = (env) => {
  if (isKillSwitchSet(env)) {
    disabledLine();
    return true;
  }
  if (!isSqliteAvailable(env)) {
    unavailableLine();
    return true;
  }
  return false;
};

const runInit = (flags) => {
  if (cannotProject(process.env)) return 0;
  const handle = openTeamDb({ teamRoot: teamRootFrom(flags), rebuild: Boolean(flags.rebuild) });
  try {
    if (!integrityCheck(handle.db)) {
      teamDbFail('E_DB_CORRUPT', `${handle.dbPath} failed PRAGMA integrity_check`, 2);
    }
    process.stdout.write(`${describeHandle(handle)}\n`);
    return 0;
  } finally {
    handle.db.close();
  }
};

const runCheck = (flags) => {
  if (isKillSwitchSet(process.env)) {
    disabledLine();
    return 1;
  }
  if (!isSqliteAvailable(process.env)) {
    unavailableLine();
    return 1;
  }
  const handle = checkTeamDb({ teamRoot: teamRootFrom(flags) });
  process.stdout.write(`${describeHandle(handle)}\n`);
  return 0;
};

const runSync = (flags) => {
  if (cannotProject(process.env)) return 0;
  if (flags.rebuild && flags['no-rebuild']) teamDbFail('E_USAGE', '--rebuild and --no-rebuild are exclusive', 3);
  let result;
  try {
    result = syncProjection({
      teamRoot: teamRootFrom(flags),
      slug: flags.slug ?? null,
      maintain: Boolean(flags.maintain),
      prune: Boolean(flags.prune),
      vacuum: Boolean(flags.vacuum),
      rebuild: Boolean(flags.rebuild),
      noRebuild: Boolean(flags['no-rebuild']),
      deadlineMs: flags['deadline-ms'],
    });
  } catch (error) {
    if (error instanceof TeamDbError && error.code === 'E_DB_BUSY' && flags.slug) error.exitCode = 4;
    throw error;
  }
  // JSON output narrows stdout to one line; failures still print on stderr so
  // AC-2.5 holds in every output mode.
  for (const failure of result.errors) {
    process.stderr.write(`${failure.path}: ${failure.reason}\n`);
  }
  if (flags.json) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return result.exitCode;
  }
  if (!flags.quiet) process.stdout.write(`${describeSyncResult(result)}\n`);
  return result.exitCode;
};

const runMigrateTasks = (flags) => {
  if (cannotProject(process.env)) return 0;
  if (flags.rebuild && flags['no-rebuild']) teamDbFail('E_USAGE', '--rebuild and --no-rebuild are exclusive', 3);
  const teamRoot = teamRootFrom(flags);
  // Mirrors openTeamDb's resolution for the CLI call shape: a concrete teamRoot
  // and no dbPath, so only AI_RULES_TEAM_DB_PATH can override the file.
  const dbPath = path.resolve(process.env.AI_RULES_TEAM_DB_PATH || path.join(teamRoot, DB_FILE));
  let database = 'created';
  try {
    if (fs.statSync(dbPath).size > 0) database = 'existing';
  } catch {
    /* absent or unreadable; openTeamDb reports the real error */
  }
  const result = syncProjection({
    teamRoot,
    slug: null,
    maintain: false,
    prune: false,
    vacuum: false,
    rebuild: Boolean(flags.rebuild),
    noRebuild: Boolean(flags['no-rebuild']),
  });
  for (const failure of result.errors) {
    process.stderr.write(`${failure.path}: ${failure.reason}\n`);
  }
  if (flags.json) {
    process.stdout.write(`${JSON.stringify({ database, ...result })}\n`);
    return result.exitCode;
  }
  if (!flags.quiet) {
    process.stdout.write(
      `migrate-tasks: database=${database} inserted=${result.inserted} updated=${result.updated} ` +
        `unchanged=${result.unchanged} absent=${result.absent} failed=${result.failed} ` +
        `pruned=${result.pruned} rebuilt=${result.rebuilt}\n`,
    );
  }
  return result.exitCode;
};

const openDashboard = (url) => {
  try {
    const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
    spawn(command, [url], { detached: true, stdio: 'ignore' }).unref();
  } catch {
    /* opening a browser is a convenience, never a failure */
  }
};

const runServe = async (flags) => {
  if (isKillSwitchSet(process.env)) {
    disabledLine();
    return 0;
  }
  if (!isSqliteAvailable(process.env)) {
    unavailableLine();
    return 0;
  }
  // Loaded here, not at module scope: `init`, `sync` and `check` must not pay
  // for the server, the dashboard strings or the OpenAPI document.
  const api = await import('./team-db-api.mjs');
  const host = typeof flags.host === 'string' ? flags.host.trim() : api.DEFAULT_HOST;
  const allowRemote = Boolean(flags['allow-remote']);
  if (!host) teamDbFail('E_USAGE', '--host needs a value', 3);
  if (!api.LOOPBACK_HOSTS.includes(host) && !allowRemote) {
    teamDbFail('E_USAGE', `--host ${host} is not loopback; pass --allow-remote to bind it`, 3);
  }
  if (allowRemote && (host === '0.0.0.0' || host === '::' || host === '::0')) {
    teamDbFail('E_USAGE', `--allow-remote refuses the wildcard address ${host}; name the exact interface`, 3);
  }
  const port = flags.port === undefined ? api.DEFAULT_PORT : Number(flags.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) teamDbFail('E_USAGE', '--port must be an integer between 0 and 65535', 3);
  const info = await api.startServer({ host, port, teamRoot: teamRootFrom(flags), allowRemote });
  process.stdout.write(`${api.describeServer(info)}\n`);
  if (!api.LOOPBACK_HOSTS.includes(info.host)) {
    process.stderr.write(`WARNING: team-db is bound to ${info.host}:${info.port}, not loopback\n`);
  }
  if (flags.open) openDashboard(info.url);
  const shutdown = () => {
    info.close().then(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return new Promise(() => {});
};

export async function runCli(argv) {
  const { command, flags } = parseArgs(argv);
  if (command === 'help') {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  if (command === 'init') return runInit(flags);
  if (command === 'check') return runCheck(flags);
  if (command === 'migrate-tasks') return runMigrateTasks(flags);
  if (command === 'serve') return runServe(flags);
  return runSync(flags);
}

const invokedDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (invokedDirectly) {
  try {
    process.exitCode = await runCli(process.argv.slice(2));
  } catch (error) {
    if (error instanceof TeamDbError) {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = error.exitCode;
    } else {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 2;
    }
  }
}
