import type { IJsonObject } from '@stainlex/config';

import type { IReadOnlyExampleField } from './i-read-only-example-field.js';

/**
 * A README example's params with the read-only fields taken out, and the fields that were.
 */
export interface IReadOnlyStripOutcome {
  /** The params without the read-only fields. */
  params: IJsonObject;
  /** The fields taken out, in the params' order. */
  dropped: readonly IReadOnlyExampleField[];
}
