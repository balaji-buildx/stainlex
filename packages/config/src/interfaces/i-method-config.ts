/**
 * The object form of a `resources.<r>.methods.<name>` entry (F6).
 *
 * @remarks
 * Only the keys the SDK model reads are typed here: the variant, the endpoint, the alias target and
 * the per-target inclusion, deprecation and docs keys. Every other key of the object form is still
 * reported as not yet honoured by the unhonoured-key report.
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
}
