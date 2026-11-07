/**
 * A method's `default_request_options`, as far as stainlex reads it (F12, M2a task 28). Unconfirmed
 * name.
 *
 * @remarks
 * Kept apart from a resource's `default_request_options` (`IResourceRequestOptionsConfig`), because
 * the config reference gives a method only `timeout` and `max_retries`, and a resource only
 * `headers`.
 */
export interface IMethodRequestOptionsConfig {
  /**
   * The method's timeout of one attempt: milliseconds, an ISO 8601 duration such as `PT2S`, or
   * `null`. The schema checks only the type; the SDK model parses the value (`DurationService`) and
   * refuses `null` with `Config/NotYetHonoured` (N8).
   */
  readonly timeout?: number | string | null;
  /** How many times the method retries a transient failure. */
  readonly max_retries?: number;
}
