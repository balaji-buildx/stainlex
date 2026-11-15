import type { ISeedEnvironment } from '../interfaces/seed-plan.interface.ts';

/** The repo-local `UV_PYTHON_INSTALL_DIR`, relative to the repository root. */
export const interpreterCache: string;

/** The variables that make uv use only the seeded interpreters. */
export function resolvePythonEnvironment(repositoryRoot: string): ISeedEnvironment;
