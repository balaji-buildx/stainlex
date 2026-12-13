#!/usr/bin/env node
// The image's HEALTHCHECK for `stainlex monitor daemon` (F48, D-9).
//
// Reads the health file the daemon rewrites on every pass (`IDaemonHealth` in `@stainlex/monitor`: `writtenAt` and
// `staleAfter`, both ISO 8601 UTC strings) and exits 0 while now is before `staleAfter`, 1 otherwise. A missing,
// unreadable or invalid file also exits 1. It reads one file, writes nothing and opens no network connection.
//
// The startup grace is the Dockerfile's `--start-period`, not this script: before the daemon's first write the file
// is missing and this exits 1, which Docker ignores during the start period.
//
// The script is standalone (no imports from the workspace) because the image may not have `@stainlex/monitor` to
// import. `tools/monitor-healthcheck.spec.ts` keeps it in step with the package: it asserts the default file name is
// `daemonHealthFileName` and runs the script on a file written by the real `DaemonHealthService`.
//
// Usage: node healthcheck.mjs [health-file]      (default /state/daemon-health.json)

import { readFileSync } from 'node:fs';
import process from 'node:process';

/** The health file on the image's state volume; `daemonHealthFileName` is its name. */
const defaultHealthPath = '/state/daemon-health.json';

/**
 * Decides whether the daemon is live.
 *
 * @param {string} path - the health file.
 * @param {number} nowMs - the time of the check, read once by the caller.
 * @returns {boolean} true when the file parses, `staleAfter` is a valid time and `nowMs` is before it.
 */
function isDaemonLive(path, nowMs) {
  let health;
  try {
    health = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return false;
  }
  if (typeof health !== 'object' || health === null || typeof health.staleAfter !== 'string') {
    return false;
  }
  return nowMs < Date.parse(health.staleAfter);
}

process.exitCode = isDaemonLive(process.argv[2] ?? defaultHealthPath, Date.now()) ? 0 : 1;
