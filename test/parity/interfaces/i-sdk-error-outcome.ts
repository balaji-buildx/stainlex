/**
 * The error one SDK threw, reduced to what is compared.
 */
export interface ISdkErrorOutcome {
  /** The error's class name, for example `RateLimitError`. Both SDKs export the same names. */
  className: string;
  /** Its HTTP status, or `null` for an error without one, such as a connection error. */
  status: number | null;
}
