import type { IJsonObject } from '@stainlex/config';

import type { IConfigOrigin } from './i-config-origin.js';
import type { IPointerOrigin } from './i-pointer-origin.js';

/**
 * The spec as it stands after a transform: the document, and the way back from each node to the
 * file and the config entry it came from.
 *
 * @remarks
 * Every command builds a new outcome and never changes the one it was given, so an entry that
 * fails part-way leaves the previous outcome intact for the later stages (F5).
 */
export interface ITransformOutcome {
  /** The transformed document. */
  readonly data: IJsonObject;
  /** Where each subtree was read from, kept in step with every structural edit. */
  readonly origins: readonly IPointerOrigin[];
  /** Which transform entry wrote each subtree. */
  readonly configOrigins: readonly IConfigOrigin[];
}
