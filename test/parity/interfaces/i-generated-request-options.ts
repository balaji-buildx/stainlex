/**
 * The per-request options of the generated SDK that the cases use.
 */
export interface IGeneratedRequestOptions {
  /** The request's time limit in milliseconds. */
  timeout?: number;
  /** The request's retry limit. */
  maxRetries?: number;
  /** Extra headers. */
  headers?: Readonly<Record<string, string>>;
  /** Cancels the request. */
  signal?: AbortSignal;
}
