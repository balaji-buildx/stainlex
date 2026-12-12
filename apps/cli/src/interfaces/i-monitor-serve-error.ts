/**
 * The body of a `monitor serve` answer that is not the run's totals (F48, M16 design §8).
 */
export interface IMonitorServeError {
  /** A fixed message from `monitor-serve.constant.ts`; never a check's body, a secret or an error's text. */
  error: string;
}
