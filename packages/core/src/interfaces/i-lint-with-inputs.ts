import type { IBuildOutcome } from './i-build-outcome.js';
import type { IWatchRun } from './i-watch-run.js';

/**
 * One `lint` run, with the files it read, for `lint --watch` to watch next.
 */
export interface ILintWithInputs extends IWatchRun<IBuildOutcome> {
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
