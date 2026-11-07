/**
 * A method's own request defaults, from its `default_request_options` (F12 contract 2, M2a task 28).
 *
 * @remarks
 * A per-request option beats them, and they beat the constructor's and the config's values
 * (ruling M2-Q45). A field is `null` when the method leaves it to the client: unset, refused
 * (`timeout: null`, ruling N8) or invalid (`Config/InvalidDuration`).
 */
export interface IRequestDefaultsModel {
  /** The method's timeout of one attempt, in milliseconds, or `null`. */
  timeoutMs: number | null;
  /** How many times the method retries a transient failure, or `null`. */
  maxRetries: number | null;
}
