// What the offline seed tools share: reading a pinned input list, hashing it into a cache key, and
// recording or checking that a cache directory was seeded for that key.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

/** The marker file a finished seed leaves in its cache directory, holding the cache key. */
const KEY_MARKER = '.seed-key';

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
 * Hashes a pin list into the cache key. The key is the SHA-256 of the sorted pins, so reordering or
 * re-commenting the file does not change it and any added, removed or re-versioned pin does.
 *
 * @param {readonly string[]} pins - the pins.
 * @returns {string} the 64-character hex key.
 */
export function computeCacheKey(pins) {
  return createHash('sha256')
    .update([...pins].sort().join('\n'))
    .digest('hex');
}

/**
 * Reads a pinned input list from disk and returns its pins and cache key.
 *
 * @param {string} pinFilePath - the pin list.
 * @returns {{ pins: string[], cacheKey: string }} the pins and their key.
 */
export function loadPins(pinFilePath) {
  const pins = parsePins(readFileSync(pinFilePath, 'utf8'));
  return { pins, cacheKey: computeCacheKey(pins) };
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
 * @throws {Error} with the seed command named, when the marker is missing or holds another key.
 */
export function requireSeeded(cacheDirectory, cacheKey, seedCommand) {
  const markerPath = join(cacheDirectory, KEY_MARKER);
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
 */
export function markSeeded(cacheDirectory, cacheKey) {
  writeFileSync(join(cacheDirectory, KEY_MARKER), `${cacheKey}\n`);
}

/**
 * Runs one planned command, inheriting this process's output.
 *
 * @param {import('../interfaces/seed-plan.interface.ts').ISeedCommand} step - the command, with the
 *   environment variables to add to this process's.
 * @throws {Error} when it does not exit 0.
 */
export function runStep({ command, args, cwd, env }) {
  const outcome = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (outcome.status !== 0) {
    throw new Error(`seed step failed (${String(outcome.status)}): ${command} ${args.join(' ')}`);
  }
}
