import type { ISeedEnvironment } from '../interfaces/seed-plan.interface.ts';

/** The repo-local `GOMODCACHE`, relative to the repository root. */
export const moduleCache: string;

/** The variables that make a Go build read only the seeded modules. */
export function resolveGoEnvironment(repositoryRoot: string): ISeedEnvironment;
