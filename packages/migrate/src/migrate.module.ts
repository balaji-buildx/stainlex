import { KeyPathService, type IConfigModule } from '@stainlex/config';
import {
  DiagnosticCollector,
  diagnosticCatalogue,
  FailOnPolicyService,
} from '@stainlex/diagnostics';
import {
  ExtraFilesUpdaterService,
  ReleaseConfigService,
  ReleaseJsonService,
  ReleaseManifestService,
} from '@stainlex/release';
import { extensionCatalogue, honouredExtensions } from '@stainlex/sdk-model';
import { YamlEditService, YamlSourceService } from '@stainlex/source-positions';
import {
  BaselineCompileCheckService,
  GoSurfaceReader,
  PythonSurfaceReader,
  SurfaceDiffService,
  TypeScriptSurfaceReader,
} from '@stainlex/surface';
import type { IClock } from '@stainlex/writer-kit';

import { honouredLocalKeys } from './constants/honoured-local-keys.constant.js';
import { migrationRenames } from './constants/migration-renames.constant.js';
import {
  parityMockPort,
  parityProxyPort,
  paritySuites,
} from './constants/parity-runner.constant.js';
import type { IExportCheckParts } from './interfaces/i-export-check-parts.js';
import type { IMigrateModule } from './interfaces/i-migrate-module.js';
import type { IParityModuleParts } from './interfaces/i-parity-module-parts.js';
import { AdoptionDatePairingService } from './services/adoption-date-pairing.service.js';
import { AdoptionInputPinningService } from './services/adoption-input-pinning.service.js';
import { AdoptionLayoutService } from './services/adoption-layout.service.js';
import { AdoptionPreconditionService } from './services/adoption-precondition.service.js';
import { AdoptionReleaseStateService } from './services/adoption-release-state.service.js';
import { AdoptionReleasePathService } from './services/adoption-release-path.service.js';
import { AdoptionWorkflowScanService } from './services/adoption-workflow-scan.service.js';
import { AdoptionWorkspaceService } from './services/adoption-workspace.service.js';
import { ExportCheckService } from './services/export-check.service.js';
import { MigrationClassificationService } from './services/migration-classification.service.js';
import { MigrationReportService } from './services/migration-report.service.js';
import { MigrationRewriteService } from './services/migration-rewrite.service.js';
import { ParityRunnerService } from './services/parity-runner.service.js';
import { WireComparisonService } from './services/wire-comparison.service.js';
import { WireRecordingService } from './services/wire-recording.service.js';

/**
 * Wires the migrate package: constructs its services and hands them to the composition root.
 *
 * @param configModule - the config package's services, whose key-ownership registry and edition
 *   service, and honoured-key judgement the classification reuses.
 * @param exportCheckParts - the file system and git services `migrate --check-export` reads an
 *   export through.
 * @param clock - the only source of time, which `adopt`'s release-state step ages release PRs by.
 * @param parityParts - the process runner, toolchain, mock server and limits the parity runner's
 *   readers, compile check and wire recorder run through.
 * @returns the package's services.
 * @remarks
 * There is no dependency-injection framework. The composition root in `packages/core` calls this
 * once.
 */
export function createMigrateModule(
  configModule: IConfigModule,
  exportCheckParts: IExportCheckParts,
  clock: IClock,
  parityParts: IParityModuleParts,
): IMigrateModule {
  const adoptionDatePairingService = new AdoptionDatePairingService({
    gitRepositoryService: exportCheckParts.gitRepositoryService,
  });
  const releaseJsonService = new ReleaseJsonService();
  const yamlSourceService = new YamlSourceService();
  return {
    adoptionDatePairingService,
    adoptionInputPinningService: new AdoptionInputPinningService({ adoptionDatePairingService }),
    adoptionLayoutService: new AdoptionLayoutService({
      gitRepositoryService: exportCheckParts.gitRepositoryService,
    }),
    adoptionPreconditionService: new AdoptionPreconditionService({
      gitRepositoryService: exportCheckParts.gitRepositoryService,
    }),
    adoptionReleaseStateService: new AdoptionReleaseStateService({
      gitRepositoryService: exportCheckParts.gitRepositoryService,
      releaseManifestService: new ReleaseManifestService(releaseJsonService),
      releaseConfigService: new ReleaseConfigService(releaseJsonService, yamlSourceService),
      clock,
    }),
    adoptionWorkflowScanService: new AdoptionWorkflowScanService({
      gitRepositoryService: exportCheckParts.gitRepositoryService,
    }),
    adoptionWorkspaceService: createAdoptionWorkspaceService(exportCheckParts),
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
    parityRunnerService: createParityRunnerService(exportCheckParts, parityParts),
  };
}

/**
 * Wires `adopt`'s scratch clone service with the release package's readers, which write the
 * manifest version into T1's release-managed paths.
 *
 * @param exportCheckParts - the git service the clone is made and read through.
 * @returns the service.
 */
function createAdoptionWorkspaceService(
  exportCheckParts: IExportCheckParts,
): AdoptionWorkspaceService {
  const { gitRepositoryService } = exportCheckParts;
  const json = new ReleaseJsonService();
  const yamlSourceService = new YamlSourceService();
  return new AdoptionWorkspaceService({
    gitRepositoryService,
    adoptionReleasePathService: new AdoptionReleasePathService({
      gitRepositoryService,
      releaseManifestService: new ReleaseManifestService(json),
      releaseConfigService: new ReleaseConfigService(json, yamlSourceService),
      extraFilesUpdaterService: new ExtraFilesUpdaterService(json, yamlSourceService),
      createCollector: () => new DiagnosticCollector(diagnosticCatalogue),
    }),
  });
}

/**
 * Wires the parity runner (M7 task 631): the compile check, the TypeScript, Python and Go readers,
 * the surface diff and the wire services, all running through the composition root's runner and
 * toolchain, with the Python and Go suites, the default mock port and the proxy port after it.
 *
 * @param exportCheckParts - the git service the baseline ref is resolved and written through.
 * @param parityParts - the process runner, toolchain, mock server and limits.
 * @returns the service.
 */
function createParityRunnerService(
  exportCheckParts: IExportCheckParts,
  parityParts: IParityModuleParts,
): ParityRunnerService {
  const { gitRepositoryService } = exportCheckParts;
  const { processRunner, toolchain, mockServer, limits } = parityParts;
  return new ParityRunnerService({
    gitRepositoryService,
    baselineCompileCheckService: new BaselineCompileCheckService(
      gitRepositoryService,
      processRunner,
      toolchain,
      limits,
    ),
    readers: [
      new TypeScriptSurfaceReader(),
      new PythonSurfaceReader(toolchain, processRunner),
      new GoSurfaceReader(toolchain, processRunner),
    ],
    surfaceDiffService: new SurfaceDiffService(),
    wireRecordingService: new WireRecordingService(processRunner, toolchain, mockServer, limits),
    wireComparisonService: new WireComparisonService(),
    suites: paritySuites,
    mockPort: parityMockPort,
    proxyPort: parityProxyPort,
    createCollector: () => new DiagnosticCollector(diagnosticCatalogue),
  });
}
