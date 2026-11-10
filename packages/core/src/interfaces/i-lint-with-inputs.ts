import type { IBuildOutcome } from './i-build-outcome.js';

/**
 * One `lint` run, with the files it read, for `lint --watch` to watch next.
 */
export interface ILintWithInputs {
  /** How the run ended. */
  outcome: IBuildOutcome;
  /**
   * Every local file the run read or tried to read: the workspace file, the config, each root
   * spec and every file a spec's `$ref`s reached, missing or broken ones included, absolute and
   * POSIX, sorted. A remote document is left out.
   */
  inputPaths: readonly string[];
  /**
   * Whether `inputPaths` is every input: discovery returned and the spec load returned. A run that
   * stopped earlier knows only some of them.
   */
  areInputPathsComplete: boolean;
  /**
   * The workspace root the outcome's diagnostic locations are relative to, absolute and POSIX:
   * `lint --fix` resolves a config location's `file` against it.
   */
  rootDirectory: string;
  /**
   * The discovered config file, absolute and POSIX, or `null` when discovery did not return: the
   * only file `lint --fix` writes.
   */
  configPath: string | null;
}
