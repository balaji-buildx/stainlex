/**
 * The third argument of a Worker's `scheduled` handler (F48, M16 appendix §A.4, facts G10): only the member the entry
 * calls.
 */
export interface IWorkersExecutionContext {
  /**
   * Keeps the invocation alive until the work settles; the first rejection becomes the run's recorded status.
   *
   * @param promise - the work.
   */
  waitUntil<T>(promise: Promise<T>): void;
}
