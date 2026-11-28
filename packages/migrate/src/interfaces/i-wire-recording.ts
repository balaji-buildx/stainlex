import type { IChildProcessOutcome } from '@stainlex/writer-kit';

import type { IRecordedRequest } from './i-recorded-request.js';

/**
 * One tree's wire recording: what its suite sent, and how each of the suite's commands ended.
 */
export interface IWireRecording {
  /** Every request the suite sent through the proxy, in arrival order. */
  readonly requests: IRecordedRequest[];
  /**
   * One outcome per suite command, in the request's order. The exit code and output say whether the
   * suite started at all and which tests failed, which the parity runner reads (task 631).
   */
  readonly outcomes: readonly IChildProcessOutcome[];
}
