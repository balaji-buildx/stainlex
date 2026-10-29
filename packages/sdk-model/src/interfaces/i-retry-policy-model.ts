/**
 * How the generated client retries a failed request (F12).
 */
export interface IRetryPolicyModel {
  /** Retries after the first attempt; `0` means exactly one attempt. */
  maxRetries: number;
  /** The backoff delay before the first retry. */
  initialDelayMs: number;
  /** The ceiling on any one backoff delay. */
  maxDelayMs: number;
}
