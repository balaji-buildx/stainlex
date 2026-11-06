/**
 * A process started by an {@link IProcessLauncher}, from its start until it has exited.
 */
export interface ILaunchedProcess {
  /**
   * Hears what the process writes to stdout and stderr, decoded as UTF-8, in arrival order. A
   * failure to start arrives here as its message, just before the process counts as exited.
   *
   * Register before the first `await` after the launch: output is drained from the first byte, and
   * chunks written before a listener is added are not replayed to it.
   *
   * @param listener - called with each chunk.
   */
  onOutput(listener: (chunk: string) => void): void;
  /** Resolves once the process has exited, or failed to start at all. It never rejects. */
  exited: Promise<void>;
  /**
   * Whether the process has exited, or failed to start. A method, not a field, because it changes
   * while the caller awaits.
   */
  hasExited(): boolean;
  /**
   * Kills the process with every process it started, and waits until it has exited.
   *
   * @remarks
   * The launcher's tree kill: on POSIX `SIGTERM` to the process, then, after the launcher's grace
   * period, `SIGKILL` to its whole process group; on Windows `taskkill /T /F`. Bounded, so a caller's
   * `finally` can never hang, and resolves at once when the process has already exited.
   */
  stop(): Promise<void>;
}
