import type { IRecordedRequest } from './i-recorded-request.js';
import type { ISdkErrorOutcome } from './i-sdk-error-outcome.js';

/**
 * What one SDK did for one wire case.
 */
export interface ISdkRunOutcome {
  /**
   * The resolved value passed through JSON, so class instances compare by their data, or `null`
   * when the call threw. Compared whole, so it stays `unknown`.
   */
  result: unknown;
  /** The thrown error, or `null` when the call resolved. */
  error: ISdkErrorOutcome | null;
  /** Every request the proxy received during the call, in order. */
  requests: readonly IRecordedRequest[];
  /**
   * How many of the case's injected responses no request used. Anything but `0` means the SDK sent
   * fewer requests than the case planned for, so the case proves nothing about it.
   */
  unusedInjectedResponses: number;
}
