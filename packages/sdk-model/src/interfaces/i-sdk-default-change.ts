/**
 * One timeout or retry default that differs between two SDK models, which the public surface
 * cannot show.
 */
export interface ISdkDefaultChange {
  /**
   * What the default belongs to: `client` for the client-wide default, else the method's
   * {@link import('./i-sdk-method-entry.js').ISdkMethodEntry.methodKey}.
   */
  subject: string;
  /** The model field that differs, for example `timeoutMs` or `retryPolicy.maxRetries`. */
  field: string;
  /** The base side's value; `null` when the method sets none. */
  baseValue: number | null;
  /** The head side's value; `null` when the method sets none. */
  headValue: number | null;
  /**
   * The config key path responsible: `client_settings.default_timeout` or
   * `client_settings.default_retries` for the client, or the method's own
   * `default_request_options` key; `null` for a method the model records no config key for.
   */
  configKeyPath: string | null;
}
