import type { ISeedCommand, ISeedPins } from '../interfaces/seed-plan.interface.ts';

/** The marker file a finished seed leaves in its cache directory, holding the cache key. */
export const KEY_MARKER: string;

/** Reads a pinned input list, skipping blank and `#` comment lines. */
export function parsePins(text: string): string[];

/** Hashes a pin list into the order-insensitive SHA-256 cache key. */
export function computeCacheKey(pins: readonly string[], environment?: readonly string[]): string;

/** Reads a pin list from disk and returns its pins and cache key. */
export function loadPins(pinFilePath: string, environment?: readonly string[]): ISeedPins;

/** The message an unseeded cache fails with, naming the seed command. */
export function missHint(cacheDirectory: string, cacheKey: string, seedCommand: string): string;

/** Fails offline, naming the seed command, when the cache was not seeded for this key. */
export function requireSeeded(
  cacheDirectory: string,
  cacheKey: string,
  seedCommand: string,
  markerFile?: string,
): void;

/** Records that the cache directory holds what the key's pins name. */
export function markSeeded(cacheDirectory: string, cacheKey: string, markerFile?: string): void;

/** Runs one planned command, inheriting this process's output. */
export function runStep(step: ISeedCommand): void;

/** Runs one planned command and returns what it printed. */
export function captureStep(step: ISeedCommand): string;
