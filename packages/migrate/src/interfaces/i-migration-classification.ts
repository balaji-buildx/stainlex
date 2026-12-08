import type { IResolvedEditions } from '@stainlex/config';

import type { IClassifiedKey } from './i-classified-key.js';

/**
 * Everything the migration report lists about a config and its spec.
 */
export interface IMigrationClassification {
  /** Every config key once, in source order. */
  keys: readonly IClassifiedKey[];
  /** Every extension once, sorted by name. */
  extensions: readonly IClassifiedKey[];
  /** The top-level and per-target editions in force (a missing edition is the oldest). */
  editions: IResolvedEditions;
}
