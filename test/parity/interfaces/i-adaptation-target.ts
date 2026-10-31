import type { Document } from 'yaml';

import type { IAdaptableSpec } from './i-adaptable-spec.js';

/**
 * The copies an adaptation changes in place: the spec and the derived config.
 */
export interface IAdaptationTarget {
  /** The parsed copy of the spec. */
  spec: IAdaptableSpec;
  /** The parsed copy of the derived config. */
  config: Document;
}
