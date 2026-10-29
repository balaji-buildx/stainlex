import type { IReadmeExampleRequestConfig } from './i-readme-example-request-config.js';

/**
 * The `readme.example_requests` section of `stainless.yml`, as far as M0 reads it (F34).
 *
 * @remarks
 * `default` is the slot the other slots inherit from, so it is the only one a minimal README needs.
 * The rest are reported as not yet honoured.
 */
export interface IReadmeExampleRequestsConfig {
  /** The request the usage example is rendered from. */
  readonly default?: IReadmeExampleRequestConfig;
}
