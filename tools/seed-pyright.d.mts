import type { IPyrightSeedPlan } from './interfaces/seed-plan.interface.ts';

/** The pnpm script that seeds the pyright cache. */
export const seedCommand: string;

/** The pin list, relative to the repository root. */
export const pinFile: string;

/** Where the seeded pyright's entry point is, a Node script under `.cache/pyright/`. */
export function resolvePyrightEntry(repositoryRoot: string): string;

/** Plans the seed without running it. */
export function planPyrightSeed(repositoryRoot: string): IPyrightSeedPlan;

/** Empties the cache, installs the pinned package online, and records the cache key. */
export function seedPyright(repositoryRoot: string): void;
