/**
 * Shared exclusive lock for the self-learning journal.
 *
 * Ownership is a POSIX `flock` held by a short-lived `perl` helper, not the
 * presence of the lock file. The helper polls its parent pid and exits when
 * that process dies, so a killed owner cannot leave the lock stuck, and the
 * kernel drops the flock with the helper. The lock file is never unlinked:
 * a delayed `unlink` of the path deletes a newer owner's file after
 * `acquireLock` has already returned.
 *
 * `releaseLock` only drops a lock this process acquired. A token from another
 * process is ignored.
 */

import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_STALE_MS = 30000;
export const DEFAULT_MAX_ATTEMPTS = 200;
export const DEFAULT_BUSY_WAIT_MS = 10;

// `$` is literal here: only `${` interpolates.
const FLOCK_HELPER = `
use Fcntl qw(:flock);
use Time::HiRes qw(usleep time);
my ($path, $ready, $timeout_ms) = @ARGV;
open my $fh, '>>', $path or exit 2;
my $deadline = time() + ($timeout_ms / 1000.0);
my $locked = 0;
while (1) {
  if (flock($fh, LOCK_EX | LOCK_NB)) { $locked = 1; last; }
  exit 1 if time() >= $deadline;
  usleep(2000);
}
exit 1 unless $locked;
open my $rf, '>', $ready or exit 2;
print $rf "1\\n";
close $rf;
my $parent = getppid();
while (getppid() == $parent) { usleep(20000); }
unlink $ready;
flock($fh, LOCK_UN);
close $fh;
`;

const holders = new Map();
let perlReady = false;
let exitHooked = false;

function newToken() {
  return `${process.pid}:${crypto.randomBytes(8).toString('hex')}`;
}

/**
 * POSIX liveness probe: signal 0 raises ESRCH when no such pid exists, and
 * EPERM when it exists but is owned by another user (still alive).
 */
export function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return Boolean(error && error.code === 'EPERM');
  }
}

const pauseView = new Int32Array(new SharedArrayBuffer(4));

function busyWait(ms) {
  Atomics.wait(pauseView, 0, 0, ms);
}

function assertPerl() {
  if (perlReady) return;
  const probe = spawnSync('perl', ['-e', 'use Fcntl qw(:flock); use Time::HiRes qw(usleep time); exit 0'], {
    stdio: 'ignore',
  });
  if (probe.error || probe.status !== 0) {
    throw new Error('lock helper unavailable: perl with Fcntl and Time::HiRes');
  }
  perlReady = true;
}

function ensureExitHook() {
  if (exitHooked) return;
  exitHooked = true;
  process.on('exit', () => {
    for (const holder of holders.values()) {
      try { process.kill(holder.pid, 'SIGTERM'); } catch { /* already gone */ }
    }
  });
}

function stopHolder(holder) {
  try { process.kill(holder.pid, 'SIGTERM'); } catch { /* already gone */ }
  try { fs.unlinkSync(holder.ready); } catch { /* ready file already gone */ }
}

/**
 * Acquire the exclusive lock at `lockPath`, returning the token that must be
 * passed to `releaseLock`. Throws on timeout. `staleMs` is accepted and
 * ignored: a dead owner is recovered by the helper's parent-pid watch, not
 * by deleting the lock file.
 */
export function acquireLock(lockPath, options = {}) {
  assertPerl();
  const timeoutMs = options.timeoutMs
    ?? (options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS) * (options.busyWaitMs ?? DEFAULT_BUSY_WAIT_MS);
  const directory = path.dirname(lockPath);
  if (!fs.existsSync(directory)) {
    const error = new Error(`ENOENT: no such file or directory, open '${lockPath}'`);
    error.code = 'ENOENT';
    throw error;
  }
  const token = newToken();
  const ready = `${lockPath}.${token}.ready`;
  ensureExitHook();
  const child = spawn('perl', ['-e', FLOCK_HELPER, lockPath, ready, String(timeoutMs)], { stdio: 'ignore' });
  child.unref();
  child.on('error', () => {});
  child.on('exit', () => {});
  const deadline = Date.now() + timeoutMs + 500;
  while (!fs.existsSync(ready)) {
    if (!isPidAlive(child.pid) || Date.now() > deadline) {
      stopHolder({ pid: child.pid, ready });
      throw new Error('lock timeout');
    }
    busyWait(2);
  }
  holders.set(token, { pid: child.pid, ready });
  return token;
}

/**
 * Release the lock acquired as `token` in this process. A token this process
 * does not hold is a no-op, so one process cannot drop another's lock.
 */
export function releaseLock(lockPath, token) {
  void lockPath;
  const holder = holders.get(token);
  if (!holder) return;
  holders.delete(token);
  stopHolder(holder);
}
