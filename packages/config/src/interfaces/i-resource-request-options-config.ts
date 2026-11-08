import type { IJsonObject } from './i-json-value.js';

/**
 * A resource's `default_request_options`, as far as stainlex reads it (F10). Unconfirmed name.
 *
 * @remarks
 * Kept apart from a method's `default_request_options` (`timeout`, `max_retries`, F12), because the
 * config reference gives a resource only `headers`.
 */
export interface IResourceRequestOptionsConfig {
  /**
   * The headers sent on every request of the resource and its sub-resources, by name. The schema
   * accepts any value; the SDK model takes only strings.
   */
  readonly headers?: IJsonObject;
}
