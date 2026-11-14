/**
 * The variables that pin uv to the seeded interpreters. Declared here, not in
 * `tools/interfaces/seed-plan.interface.ts`, because `@stainlex/target-python` imports this module
 * from its build, and a `.ts` interface it reached would be compiled and emitted beside its source.
 */
export interface IPythonEnvironment {
  /** Any variable name to its value, so the variables pass wherever a child environment is taken. */
  readonly [name: string]: string;
  /** The repo-local interpreter directory, `<repo>/.cache/uv-python`. */
  readonly UV_PYTHON_INSTALL_DIR: string;
  /** `only-managed`, so a Python on `PATH` or in uv's user directory is never picked. */
  readonly UV_PYTHON_PREFERENCE: string;
}

/** The repo-local `UV_PYTHON_INSTALL_DIR`, relative to the repository root. */
export const interpreterCache: string;

/** The variables that make uv use only the seeded interpreters. */
export function resolvePythonEnvironment(repositoryRoot: string): IPythonEnvironment;
