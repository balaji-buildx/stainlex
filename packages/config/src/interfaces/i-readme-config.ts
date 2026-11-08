import type { ReadmeExampleTypeForm } from '../constants/readme-example-slots.constant.js';
import type { IReadmeExampleRequestsConfig } from './i-readme-example-requests-config.js';
import type { IReadmeExampleTypeConfig } from './i-readme-example-type-config.js';

/**
 * The `readme` section of `stainless.yml` (F34).
 */
export interface IReadmeConfig {
  /** The requests the README's code examples are rendered from. */
  readonly example_requests?: IReadmeExampleRequestsConfig;
  /** The models that illustrate each kind of type, by form. */
  readonly example_types?: Partial<Record<ReadmeExampleTypeForm, IReadmeExampleTypeConfig>>;
  /** Whether the README carries the attribution line; `true` when unset (F34, M2-Q31). */
  readonly include_stainless_attribution?: boolean;
}
