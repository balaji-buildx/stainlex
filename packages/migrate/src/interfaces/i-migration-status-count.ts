import type { MigrationKeyStatus } from '../enums/migration-key-status.enum.js';

/**
 * How many keys or extensions have one status.
 */
export interface IMigrationStatusCount {
  /** The status. */
  status: MigrationKeyStatus;
  /** How many have it; `0` is listed too, so every report carries every status. */
  count: number;
}
