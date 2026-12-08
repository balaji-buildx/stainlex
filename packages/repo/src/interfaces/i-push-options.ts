/**
 * How `GitRepositoryService.pushFastForward` pushes, beyond the branches: neither option ever
 * forces.
 */
export interface IPushOptions {
  /**
   * The caller's step, called with no arguments at most `pushAttemptLimit - 1` times, each time
   * after a rejection and the fetch (for example, the integration that produced the branches).
   * Without one, the push alone is tried again.
   */
  readonly redoStep?: () => Promise<void>;
  /**
   * Whether the remote must take every branch or none (`--atomic`, an all-or-nothing flag);
   * without it a remote may take some branches and refuse others.
   */
  readonly isAtomic?: boolean;
}
