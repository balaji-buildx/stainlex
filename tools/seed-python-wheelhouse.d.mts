import type { IPythonSeedPlan } from './interfaces/seed-plan.interface.ts';

/** The pnpm script that seeds the wheelhouse. */
export const seedCommand: string;

/** The pin list, relative to the repository root. */
export const pinFile: string;

/** Plans the seed without running it. */
export function planPythonSeed(repositoryRoot: string): IPythonSeedPlan;

/** Fails, naming `pnpm seed:python`, unless the wheelhouse was seeded for the current pins. */
export function requirePythonWheelhouse(repositoryRoot: string): void;

/** Downloads every pinned wheel into the wheelhouse, online, and records the cache key. */
export function seedPythonWheelhouse(repositoryRoot: string): void;
