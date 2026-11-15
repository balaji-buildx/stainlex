import type { IActiveWatch } from '../interfaces/i-active-watch.js';
import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { IFileWatchHandle } from '../interfaces/i-file-watch-handle.js';
import type { ILintWatchParts } from '../interfaces/i-lint-watch-parts.js';
import type { ILintWatchSession } from '../interfaces/i-lint-watch-session.js';

/**
 * Runs `lint --watch` (F42): lints once, then again after every settled change to a file the
 * last run read, until stopped. `preview --watch` runs the same loop over a preview.
 *
 * @remarks
 * - Each run is a whole `lint`: no stage is cached in M1, and remote `$ref`s are fetched again.
 * - Before the first run it watches the candidate files: the named and fallback config and spec,
 *   and every workspace file discovery would look for. So an edit during the first run, or the fix
 *   to a workspace file or config that is broken or missing from the start, is seen.
 * - After each run it watches the files that run read: the workspace file, the config and every
 *   local spec file, including a `$ref` target that was missing or broken. A run that stopped
 *   before it had read them all keeps every file watched before as well.
 * - The wait is trailing, `debounceMs` after the last change. Runs never overlap. Changes during
 *   a run are kept and start one wait as soon as the run ends, so a burst's last change is never
 *   dropped.
 * - Every run is reported, failing or not. A run that throws something other than a deliberate
 *   failure, a watch that cannot be reopened and a watch that fails later are reported as faults,
 *   and watching goes on with what was watched before. A watch that cannot be opened at all, before
 *   the first run, ends the watch with that error, since nothing could ever start a run.
 * - The wait uses the global timers, which tests replace with fake ones. Timing decides only when
 *   a run starts, never what it reports (P3).
 */
export class LintWatchService<TOutcome> {
  /**
   * @param parts - the lint run, the candidate files, the file watcher and the debounce.
   */
  constructor(private readonly parts: ILintWatchParts<TOutcome>) {}

  /**
   * Watches until `signal` is aborted.
   *
   * @param request - what each run lints.
   * @param onOutcome - receives each run's outcome.
   * @param onFault - receives what a run threw when it was not a deliberate failure, and watch
   *   failures.
   * @param signal - ends the watch; a run in progress finishes and is reported first.
   * @returns once the watch has ended and its files are no longer watched.
   * @throws Error when the candidate files cannot be watched at all.
   */
  async watch(
    request: IBuildRequest,
    onOutcome: (outcome: TOutcome) => void,
    onFault: (error: unknown) => void,
    signal: AbortSignal,
  ): Promise<void> {
    const session: ILintWatchSession<TOutcome> = {
      request,
      onOutcome,
      onFault,
      signal,
      changeCount: 0,
      restartWait: null,
    };
    const candidatePaths = this.parts.listCandidatePaths(request);
    let activeWatch: IActiveWatch = {
      paths: candidatePaths,
      handle: this.openWatch(session, candidatePaths),
    };
    try {
      while (!signal.aborted) {
        session.changeCount = 0;
        const nextPaths = await this.runLint(session, activeWatch.paths);
        // Read through the session: the loop condition narrowed `signal.aborted`, but a run awaits.
        if (session.signal.aborted) {
          break;
        }
        activeWatch = this.replaceWatch(session, activeWatch, nextPaths);
        await this.waitForSettledChange(session);
      }
    } finally {
      activeWatch.handle.close();
    }
  }

  /**
   * Runs `lint` once and reports it.
   *
   * @returns the files to watch next, sorted.
   */
  private async runLint(
    session: ILintWatchSession<TOutcome>,
    watchedPaths: readonly string[],
  ): Promise<readonly string[]> {
    try {
      const { outcome, inputPaths, areInputPathsComplete } = await this.parts.lint(session.request);
      session.onOutcome(outcome);
      const nextPaths = areInputPathsComplete ? inputPaths : [...watchedPaths, ...inputPaths];
      return [...new Set(nextPaths)].sort();
    } catch (error) {
      session.onFault(error);
      return watchedPaths;
    }
  }

  /**
   * Opens the watch on the next files before closing the current one, so no change falls between.
   *
   * @returns the new watch, or the current one when the new one cannot be opened (a fault).
   */
  private replaceWatch(
    session: ILintWatchSession<TOutcome>,
    activeWatch: IActiveWatch,
    nextPaths: readonly string[],
  ): IActiveWatch {
    try {
      const handle = this.openWatch(session, nextPaths);
      activeWatch.handle.close();
      return { paths: nextPaths, handle };
    } catch (error) {
      session.onFault(error);
      return activeWatch;
    }
  }

  /** Watches `paths`, counting their changes and reporting a later watch failure as a fault. */
  private openWatch(
    session: ILintWatchSession<TOutcome>,
    paths: readonly string[],
  ): IFileWatchHandle {
    return this.parts.fileWatcher.watch(
      paths,
      () => this.recordChange(session),
      (error) => session.onFault(error),
    );
  }

  /** Counts a change, and restarts the wait when one is going. */
  private recordChange(session: ILintWatchSession<TOutcome>): void {
    session.changeCount += 1;
    session.restartWait?.();
  }

  /**
   * Waits until a change has been followed by `debounceMs` without another, or the signal aborts.
   * A change seen during the run that just ended starts the wait at once.
   */
  private waitForSettledChange(session: ILintWatchSession<TOutcome>): Promise<void> {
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
        timer = setTimeout(finish, this.parts.debounceMs);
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
