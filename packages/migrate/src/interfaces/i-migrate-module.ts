import type { MigrationClassificationService } from '../services/migration-classification.service.js';
import type { MigrationReportService } from '../services/migration-report.service.js';
import type { MigrationRewriteService } from '../services/migration-rewrite.service.js';

/**
 * The services the migrate package wires up, handed to the composition root.
 */
export interface IMigrateModule {
  /** Gives every config key and spec extension one status and its owning feature. */
  migrationClassificationService: MigrationClassificationService;
  /** Assembles the migration report and writes it as Markdown. */
  migrationReportService: MigrationReportService;
  /** Applies `migrate --write`'s two opt-in rewrites to the config's text. */
  migrationRewriteService: MigrationRewriteService;
}
