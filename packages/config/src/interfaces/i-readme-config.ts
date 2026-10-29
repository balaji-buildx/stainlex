import type { IReadmeExampleRequestsConfig } from './i-readme-example-requests-config.js';

/**
 * The `readme` section of `stainless.yml`, as far as M0 reads it (F34).
 */
export interface IReadmeConfig {
  /** The requests the README's code examples are rendered from. */
  readonly example_requests?: IReadmeExampleRequestsConfig;
}
