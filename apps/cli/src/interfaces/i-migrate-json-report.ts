import type { IMigrationReport } from '@stainlex/core';

/**
 * What `stainlex migrate --format json` prints, and `--out` writes to `migration-report.json` (F46,
 * F42).
 *
 * @remarks
 * A document of its own: the migration report with the result schema's version in front. Its schema
 * is `migrateResultSchema`, one of the documents `stainlex schema --result` accepts.
 */
export interface IMigrateJsonReport extends IMigrationReport {
  /** The result schema's version, `cliResultSchemaVersion`. */
  schemaVersion: number;
}
