import type { IMigrationStatusCount } from './i-migration-status-count.js';

/**
 * The counts of compatibility mode §6, section 3.
 */
export interface IMigrationSummary {
  /** How many config keys were found. */
  keyCount: number;
  /** The keys by status, one entry per status in `MigrationKeyStatus` order. */
  keyStatuses: readonly IMigrationStatusCount[];
  /** How many distinct extensions the spec uses. */
  extensionCount: number;
  /** The extensions by status, one entry per status in `MigrationKeyStatus` order. */
  extensionStatuses: readonly IMigrationStatusCount[];
}
