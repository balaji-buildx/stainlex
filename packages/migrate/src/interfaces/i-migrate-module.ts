import type { AdoptionInputPinningService } from '../services/adoption-input-pinning.service.js';
import type { AdoptionLayoutService } from '../services/adoption-layout.service.js';
import type { AdoptionPreconditionService } from '../services/adoption-precondition.service.js';
import type { ExportCheckService } from '../services/export-check.service.js';
import type { MigrationClassificationService } from '../services/migration-classification.service.js';
import type { MigrationReportService } from '../services/migration-report.service.js';
import type { MigrationRewriteService } from '../services/migration-rewrite.service.js';

/**
 * The services the migrate package wires up, handed to the composition root.
 */
export interface IMigrateModule {
  /** Pins the spec and config of a Stainless repo being adopted (`adopt` precondition 3, the ladder). */
  adoptionInputPinningService: AdoptionInputPinningService;
  /** Detects the layout of a Stainless repo being adopted (`adopt` step 0). */
  adoptionLayoutService: AdoptionLayoutService;
  /** Checks the preconditions of a Stainless repo being adopted (`adopt` step 1). */
  adoptionPreconditionService: AdoptionPreconditionService;
  /** Checks a Stainless export for the items a file or a git ref can show (`--check-export`). */
  exportCheckService: ExportCheckService;
  /** Gives every config key and spec extension one status and its owning feature. */
  migrationClassificationService: MigrationClassificationService;
  /** Assembles the migration report and writes it as Markdown. */
  migrationReportService: MigrationReportService;
  /** Applies `migrate --write`'s two opt-in rewrites to the config's text. */
  migrationRewriteService: MigrationRewriteService;
}
