import { KeyPathService, type IConfigModule } from '@stainlex/config';
import { FailOnPolicyService } from '@stainlex/diagnostics';
import { extensionCatalogue, honouredExtensions } from '@stainlex/sdk-model';
import { YamlEditService } from '@stainlex/source-positions';

import { honouredLocalKeys } from './constants/honoured-local-keys.constant.js';
import { migrationRenames } from './constants/migration-renames.constant.js';
import type { IExportCheckParts } from './interfaces/i-export-check-parts.js';
import type { IMigrateModule } from './interfaces/i-migrate-module.js';
import { AdoptionDatePairingService } from './services/adoption-date-pairing.service.js';
import { AdoptionInputPinningService } from './services/adoption-input-pinning.service.js';
import { AdoptionLayoutService } from './services/adoption-layout.service.js';
import { AdoptionPreconditionService } from './services/adoption-precondition.service.js';
import { ExportCheckService } from './services/export-check.service.js';
import { MigrationClassificationService } from './services/migration-classification.service.js';
import { MigrationReportService } from './services/migration-report.service.js';
import { MigrationRewriteService } from './services/migration-rewrite.service.js';

/**
 * Wires the migrate package: constructs its services and hands them to the composition root.
 *
 * @param configModule - the config package's services, whose key-ownership registry and edition
 *   service, and honoured-key judgement the classification reuses.
 * @param exportCheckParts - the file system and git services `migrate --check-export` reads an
 *   export through.
 * @returns the package's services.
 * @remarks
 * There is no dependency-injection framework. The composition root in `packages/core` calls this
 * once.
 */
export function createMigrateModule(
  configModule: IConfigModule,
  exportCheckParts: IExportCheckParts,
): IMigrateModule {
  return {
    adoptionInputPinningService: new AdoptionInputPinningService({
      adoptionDatePairingService: new AdoptionDatePairingService({
        gitRepositoryService: exportCheckParts.gitRepositoryService,
      }),
    }),
    adoptionLayoutService: new AdoptionLayoutService({
      gitRepositoryService: exportCheckParts.gitRepositoryService,
    }),
    adoptionPreconditionService: new AdoptionPreconditionService({
      gitRepositoryService: exportCheckParts.gitRepositoryService,
    }),
    exportCheckService: new ExportCheckService(exportCheckParts),
    migrationClassificationService: new MigrationClassificationService(
      {
        keyOwnershipRegistryService: configModule.keyOwnershipRegistryService,
        unhonouredKeyReportService: configModule.unhonouredKeyReportService,
        editionService: configModule.editionService,
      },
      new KeyPathService(),
      { honouredLocalKeys, renames: migrationRenames, extensionCatalogue, honouredExtensions },
    ),
    migrationReportService: new MigrationReportService(new FailOnPolicyService()),
    migrationRewriteService: new MigrationRewriteService(new YamlEditService()),
  };
}
