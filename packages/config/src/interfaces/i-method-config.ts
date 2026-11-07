import type { IMethodRequestOptionsConfig } from './i-method-request-options-config.js';

/**
 * The object form of a `resources.<r>.methods.<name>` entry (F6).
 *
 * @remarks
 * Only the keys the SDK model reads are typed here: the variant, the endpoint, the alias target, the
 * per-target inclusion, deprecation and docs keys, the positional, envelope and body-name keys,
 * `paginated` (F13) and `default_request_options` (F12, M2a task 28).
 * Every other key of the object form is still reported as not yet honoured by the unhonoured-key
 * report.
 */
export interface IMethodConfig {
  /** `http` when absent; also `websocket`, `webhook_unwrap` or `alias`. */
  readonly type?: string;
  /** The `"<verb> <path>"` an `http` method binds to. */
  readonly endpoint?: string;
  /** The method of the same resource an `alias` method points to. */
  readonly to?: string;
  /** `true` skips the method in every SDK; a list skips it in those languages only. */
  readonly skip?: boolean | readonly string[];
  /** Generates the method only in these languages. */
  readonly only?: readonly string[];
  /** The deprecation message, or a map of messages by language with an optional `default`. */
  readonly deprecated?: string | Readonly<Record<string, string>>;
  /** `false` leaves the method out of snippet documentation. */
  readonly document?: boolean;
  /** The parameters written as positional arguments, in argument order; replaces the default. */
  readonly positional_params?: readonly string[];
  /**
   * The response property returned in place of the envelope, or `false` to return the envelope
   * whatever `settings.unwrap_response_fields` says. The schema also admits `true`.
   */
  readonly unwrap_response?: string | boolean;
  /** The argument that holds a request body that is not an object. */
  readonly body_param_name?: string;
  /**
   * `true` paginates the method by whichever scheme fits it, a scheme name pins that scheme, and
   * `false` never paginates it; unset, a `list` or `list_*` method is matched automatically (F13).
   */
  readonly paginated?: boolean | string;
  /** The method's own timeout and retry count, which beat the client's (F12 contract 2). */
  readonly default_request_options?: IMethodRequestOptionsConfig;
}
