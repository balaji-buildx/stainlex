import { resolve, sep } from 'node:path';

import type { IBuildOutcome } from '../interfaces/i-build-outcome.js';
import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { IFileWatchHandle } from '../interfaces/i-file-watch-handle.js';
import type { ILintWatchSession } from '../interfaces/i-lint-watch-session.js';
import type { ILintWithInputs } from '../interfaces/i-lint-with-inputs.js';
import type { IFileWatcher } from '../ports/file-watcher.port.js';

/**
 * Runs `lint --watch` (F42): lints once, then again after every settled change to a file the
 * last run read, until stopped.
 *
 * @remarks
 * - Each run is a whole `lint`: no stage is cached in M1, and remote `$ref`s are fetched again.
 * - The watched files are the workspace file, the config and every local spec file, collected
 *   again after each run. A run that stopped before it had read them all (a broken workspace file
 *   or config, a spec that would not load) keeps every file watched before, so the edit that fixes
 *   it is seen. A run that found no input at all watches the start directory.
 * - The wait is trailing, `debounceMs` after the last change. Runs never overlap. A change during
 *   a run is kept, and starts the wait as soon as the run ends, so a burst's last change is never
 *   dropped.
 * - Every run is reported, failing or not. A run that throws something other than a deliberate
 *   failure is reported as a fault, and watching goes on with the files watched before.
 * - The wait uses the global timers, which tests replace with fake ones. Timing decides only when
 *   a run starts, never what it reports (P3).
 */
export class LintWatchService {
  /**
   * @param lint - one `lint` run that also returns the files it read.
   * @param fileWatcher - reports changes to the watched files.
   * @param debounceMs - how long to wait after the last change.
   */
  constructor(
    private readonly lint: (request: IBuildRequest) => Promise<ILintWithInputs>,
    private readonly fileWatcher: IFileWatcher,
    private readonly debounceMs: number,
  ) {}

  /**
   * Watches until `signal` is aborted.
   *
   * @param request - what each run lints.
   * @param onOutcome - receives each run's outcome.
   * @param onFault - receives what a run threw, when it was not a deliberate failure.
   * @param signal - ends the watch; a run in progress finishes and is reported first.
   * @returns once the watch has ended and its files are no longer watched.
   */
  async watch(
    request: IBuildRequest,
    onOutcome: (outcome: IBuildOutcome) => void,
    onFault: (error: unknown) => void,
    signal: AbortSignal,
  ): Promise<void> {
    const session: ILintWatchSession = {
      request,
      onOutcome,
      onFault,
      signal,
      changeCount: 0,
      restartWait: null,
    };
    let watchedPaths: readonly string[] = [];
    let handle: IFileWatchHandle | null = null;
    try {
      while (!signal.aborted) {
        session.changeCount = 0;
        watchedPaths = await this.runLint(session, watchedPaths);
        handle?.close();
        handle = this.fileWatcher.watch(watchedPaths, () => this.recordChange(session));
        await this.waitForSettledChange(session);
      }
    } finally {
      handle?.close();
    }
  }

  /**
   * Runs `lint` once and reports it.
   *
   * @returns the files to watch next.
   */
  private async runLint(
    session: ILintWatchSession,
    watchedPaths: readonly string[],
  ): Promise<readonly string[]> {
    let nextPaths = watchedPaths;
    try {
      const { outcome, inputPaths, areInputPathsComplete } = await this.lint(session.request);
      session.onOutcome(outcome);
      nextPaths = areInputPathsComplete ? inputPaths : [...watchedPaths, ...inputPaths];
    } catch (error) {
      session.onFault(error);
    }
    if (nextPaths.length === 0) {
      return [resolve(session.request.startDirectory).split(sep).join('/')];
    }
    return [...new Set(nextPaths)].sort();
  }

  /** Counts a change, and restarts the wait when one is going. */
  private recordChange(session: ILintWatchSession): void {
    session.changeCount += 1;
    session.restartWait?.();
  }

  /**
   * Waits until a change has been followed by `debounceMs` without another, or the signal aborts.
   * A change seen during the run that just ended starts the wait at once.
   */
  private waitForSettledChange(session: ILintWatchSession): Promise<void> {
    return new Promise((settle) => {
      let timer: NodeJS.Timeout | undefined;
      const finish = (): void => {
        clearTimeout(timer);
        session.signal.removeEventListener('abort', finish);
        session.restartWait = null;
        settle();
      };
      session.restartWait = (): void => {
        clearTimeout(timer);
        timer = setTimeout(finish, this.debounceMs);
      };
      session.signal.addEventListener('abort', finish);
      if (session.signal.aborted) {
        finish();
      } else if (session.changeCount > 0) {
        session.restartWait();
      }
    });
  }
}
