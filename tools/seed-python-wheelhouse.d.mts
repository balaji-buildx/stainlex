import type { IPythonSeedPlan, ISeedHost } from './interfaces/seed-plan.interface.ts';

/** The pnpm script that seeds the wheelhouse. */
export const seedCommand: string;

/** The pin list, relative to the repository root. */
export const pinFile: string;

/** The Python the wheels are downloaded for, and the skeleton's e2e runs on. */
export const PYTHON_VERSION: string;

/** Plans the seed without running it. */
export function planPythonSeed(
  repositoryRoot: string,
  scratchDirectory: string,
  host?: ISeedHost,
): IPythonSeedPlan;

/** Computes the wheelhouse cache key: the pins plus platform, architecture, Python ABI and pip. */
export function computePythonCacheKey(repositoryRoot: string, host?: ISeedHost): string;

/** Renders the hash-pinned requirements an offline install passes with `-r`. */
export function renderInstallRequirements(repositoryRoot: string, pydanticMajor: 1 | 2): string;

/** Fails, naming `pnpm seed:python`, unless the wheelhouse was seeded for the current pins. */
export function requirePythonWheelhouse(repositoryRoot: string): void;

/** Downloads every pinned wheel into the wheelhouse, online, and records the cache key. */
export function seedPythonWheelhouse(repositoryRoot: string): void;
