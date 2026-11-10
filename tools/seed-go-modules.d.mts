import type { IGoSeedPlan } from './interfaces/seed-plan.interface.ts';

/** The pnpm script that seeds the module cache. */
export const seedCommand: string;

/** The pin list, relative to the repository root. */
export const pinFile: string;

/** Writes the `go.mod` of the scratch module that requires every pin. */
export function renderScratchGoMod(pins: readonly string[]): string;

/** Lists the distinct `module@version` entries of `go mod graph` output. */
export function parseModuleGraph(graphText: string): string[];

/** Plans the seed without running it. */
export function planGoSeed(repositoryRoot: string): IGoSeedPlan;

/** Fails, naming `pnpm seed:go`, unless the module cache was seeded for the current pins. */
export function requireGoModuleCache(repositoryRoot: string): void;

/** Downloads every pinned module and its module graph into the cache, online, and records the key. */
export function seedGoModules(repositoryRoot: string): void;
