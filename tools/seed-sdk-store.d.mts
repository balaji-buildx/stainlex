import type { ISeedPlan } from './interfaces/seed-plan.interface.ts';

/** The files CI hashes for the seed cache key. */
export const seedCacheKeyInputs: readonly string[];

/** Plans the seed without running it. */
export function planSeed(repositoryRoot: string, scratchRoot: string): ISeedPlan;

/** Builds the readme fixture and installs its SDK online into pnpm's store and metadata cache. */
export function seedSdkStore(repositoryRoot: string): void;
