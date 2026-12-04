// What the offline seed tools share: reading a pinned input list, hashing it into a cache key, and
// recording or checking that a cache directory was seeded for that key.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

/** The marker file a finished seed leaves in its cache directory, holding the cache key. */
export const KEY_MARKER = '.seed-key';

/**
 * Reads a pinned input list: one pin per line; blank lines and `#` comment lines are skipped.
 *
 * @param {string} text - the file's content.
 * @returns {string[]} the pins, in file order.
 */
export function parsePins(text) {
  return text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
}

/**
 * Hashes a pin list into the cache key. The key is the SHA-256 of the sorted pins followed by the
 * environment lines, so reordering or re-commenting the file does not change it and any added,
 * removed or re-versioned pin does. A cache of platform-specific binaries passes the platform it was
 * built for as environment lines, so a cache restored on another platform misses.
 *
 * @param {readonly string[]} pins - the pins.
 * @param {readonly string[]} [environment] - what else decides the cache's content, in order.
 * @returns {string} the 64-character hex key.
 */
export function computeCacheKey(pins, environment = []) {
  return createHash('sha256')
    .update([...[...pins].sort(), '--', ...environment].join('\n'))
    .digest('hex');
}

/**
 * Reads a pinned input list from disk and returns its pins and cache key.
 *
 * @param {string} pinFilePath - the pin list.
 * @param {readonly string[]} [environment] - what else decides the cache's content.
 * @returns {{ pins: string[], cacheKey: string }} the pins and their key.
 */
export function loadPins(pinFilePath, environment = []) {
  const pins = parsePins(readFileSync(pinFilePath, 'utf8'));
  return { pins, cacheKey: computeCacheKey(pins, environment) };
}

/**
 * The message an unseeded cache fails with, naming the command that seeds it.
 *
 * @param {string} cacheDirectory - the cache that is missing or stale.
 * @param {string} cacheKey - the key it should hold.
 * @param {string} seedCommand - the command that seeds it, such as `pnpm seed:go`.
 * @returns {string} the hint.
 */
export function missHint(cacheDirectory, cacheKey, seedCommand) {
  return (
    `The offline cache ${cacheDirectory} is not seeded for key ${cacheKey}. ` +
    `Run \`${seedCommand}\` once, online, to seed it; nothing else reads the network.`
  );
}

/**
 * Fails offline when the cache was not seeded for this key.
 *
 * @param {string} cacheDirectory - the cache directory.
 * @param {string} cacheKey - the key its pin list hashes to now.
 * @param {string} seedCommand - the command to name in the failure.
 * @param {string} [markerFile] - the marker the key is recorded in; a cache directory that holds two
 *   independently keyed seeds gives each its own.
 * @throws {Error} with the seed command named, when the marker is missing or holds another key.
 */
export function requireSeeded(cacheDirectory, cacheKey, seedCommand, markerFile = KEY_MARKER) {
  const markerPath = join(cacheDirectory, markerFile);
  const seededKey = existsSync(markerPath) ? readFileSync(markerPath, 'utf8').trim() : undefined;
  if (seededKey !== cacheKey) {
    throw new Error(missHint(cacheDirectory, cacheKey, seedCommand));
  }
}

/**
 * Records that the cache directory now holds what the key's pins name.
 *
 * @param {string} cacheDirectory - the cache directory, which must exist.
 * @param {string} cacheKey - the key to record.
 * @param {string} [markerFile] - the marker to record it in.
 */
export function markSeeded(cacheDirectory, cacheKey, markerFile = KEY_MARKER) {
  writeFileSync(join(cacheDirectory, markerFile), `${cacheKey}\n`);
}

/**
 * Spawns one planned command with the given standard streams.
 *
 * @param {import('../interfaces/seed-plan.interface.ts').ISeedCommand} step - the command, with the
 *   environment variables to add to this process's.
 * @param {import('node:child_process').StdioOptions} stdio - what to do with its streams.
 * @returns {string} its standard output, when piped.
 * @throws {Error} when it does not exit 0.
 */
function spawnStep({ command, args, cwd, env, shell = false }, stdio) {
  const outcome = spawnSync(command, args, {
    cwd,
    shell,
    stdio,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, ...env },
  });
  if (outcome.status !== 0) {
    throw new Error(`seed step failed (${String(outcome.status)}): ${command} ${args.join(' ')}`);
  }
  return outcome.stdout;
}

/**
 * Runs one planned command, inheriting this process's output.
 *
 * @param {import('../interfaces/seed-plan.interface.ts').ISeedCommand} step - the command.
 * @throws {Error} when it does not exit 0.
 */
export function runStep(step) {
  spawnStep(step, 'inherit');
}

/**
 * Runs one planned command and returns what it printed.
 *
 * @param {import('../interfaces/seed-plan.interface.ts').ISeedCommand} step - the command.
 * @returns {string} its standard output.
 * @throws {Error} when it does not exit 0.
 */
export function captureStep(step) {
  return spawnStep(step, ['ignore', 'pipe', 'inherit']);
}
