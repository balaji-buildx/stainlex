import type { IBuildOutcome } from './i-build-outcome.js';

/**
 * One `lint` run, with the files it read, for `lint --watch` to watch next.
 */
export interface ILintWithInputs {
  /** How the run ended. */
  outcome: IBuildOutcome;
  /**
   * Every local file the run read: the workspace file, the config, each root spec and every file
   * a spec's `$ref`s reached, absolute and POSIX, sorted. A remote document is left out.
   */
  inputPaths: readonly string[];
  /**
   * Whether `inputPaths` is every input: discovery returned and the spec loaded. A run that stopped
   * earlier knows only some of them.
   */
  areInputPathsComplete: boolean;
}
