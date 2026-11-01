import type { IFileWatcher } from '../ports/file-watcher.port.js';
import type { IBuildRequest } from './i-build-request.js';
import type { ILintWithInputs } from './i-lint-with-inputs.js';

/**
 * The collaborators of `LintWatchService`, grouped so the constructor stays within the parameter
 * cap.
 */
export interface ILintWatchParts {
  /** One `lint` run that also returns the files it read. */
  lint: (request: IBuildRequest) => Promise<ILintWithInputs>;
  /**
   * The files to watch before any run has said more: the named and fallback config and spec, and
   * every workspace file discovery would look for, absolute and POSIX.
   */
  listCandidatePaths: (request: IBuildRequest) => readonly string[];
  /** Reports changes to the watched files. */
  fileWatcher: IFileWatcher;
  /** How long to wait after the last change, in milliseconds. */
  debounceMs: number;
}
