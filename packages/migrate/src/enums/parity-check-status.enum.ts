/**
 * How one parity check ended in a parity run (output parity §3–§5, M7 design §3.4).
 */
export enum ParityCheckStatus {
  /** The check ran and found no difference. */
  passed = 'passed',
  /** The check ran and found at least one difference. */
  failed = 'failed',
  /** The check did not run; its outcome's `reason` says why. It never counts as a pass. */
  notRun = 'notRun',
}
