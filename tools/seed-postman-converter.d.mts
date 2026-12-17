import type { ISeedCommand, IPostmanSeedPlan } from './interfaces/seed-plan.interface.ts';

/** The pnpm script that seeds the pinned Postman converter. */
export const seedCommand: string;

/** Computes the cache key: the SHA-256 of the pinned lock's bytes, which `stainlex postman setup` records as its marker. */
export function computePostmanCacheKey(pinnedDirectory?: string): string;

/** Plans the seed without running it. */
export function planPostmanSeed(repositoryRoot: string, pinnedDirectory?: string): IPostmanSeedPlan;

/** Fails, naming `pnpm seed:postman`, unless the converter was seeded for the pinned lock. */
export function requirePostmanSeed(repositoryRoot: string, pinnedDirectory?: string): void;

/** Installs the pinned converter into `.cache/postman-converter/`, writes the marker last and returns the key. */
export function seedPostman(
  repositoryRoot: string,
  runInstall?: (step: ISeedCommand) => void,
  pinnedDirectory?: string,
): string;
