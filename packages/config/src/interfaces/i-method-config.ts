/**
 * The object form of a `resources.<r>.methods.<name>` entry (F6).
 *
 * @remarks
 * Typed only so the shorthand-or-object union is closed and validates. M0 honours the shorthand
 * string alone: an object-form method's keys are reported as not yet honoured, and the SDK model
 * does not read them.
 */
export interface IMethodConfig {
  /** `http` when absent; also `websocket`, `webhook_unwrap` or `alias`. */
  readonly type?: string;
  /** The `"<verb> <path>"` an `http` method binds to. */
  readonly endpoint?: string;
}
