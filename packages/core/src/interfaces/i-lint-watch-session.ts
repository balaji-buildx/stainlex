import type { IBuildOutcome } from './i-build-outcome.js';
import type { IBuildRequest } from './i-build-request.js';

/**
 * The state of one `lint --watch` session, shared by its loop and its file watcher's callback.
 */
export interface ILintWatchSession {
  /** What each run lints. */
  request: IBuildRequest;
  /** Receives each run's outcome. */
  onOutcome: (outcome: IBuildOutcome) => void;
  /** Receives what a run threw, when it was not a deliberate failure, and watch failures. */
  onFault: (error: unknown) => void;
  /** Ends the session once aborted. */
  signal: AbortSignal;
  /** The changes seen since the current run started. */
  changeCount: number;
  /** Restarts the debounce wait, while the session is waiting; `null` while a run is going. */
  restartWait: (() => void) | null;
}
