import type { ExtensionScanService } from '@stainlex/sdk-model';
import { createMigrateModule } from '@stainlex/migrate';
import { GitBranchService, GitRepositoryService } from '@stainlex/repo';
import { NodeFileSystem } from '@stainlex/writer-kit';

import type { IPipelineParts } from './interfaces/i-pipeline-parts.js';
import type { IStainlexCore } from './interfaces/i-stainlex-core.js';
import type { BuildService } from './services/build.service.js';
import { MigrateCommandService } from './services/migrate-command.service.js';
import { MigrateWriteService } from './services/migrate-write.service.js';

/**
 * Binds `migrate` and `adopt` to `MigrateCommandService`, over the migrate module and the build's source
 * stages.
 *
 * @param pipelineParts - the shared config, openapi and diagnostics modules and path service.
 * @param buildService - runs the source stages the report's findings come from.
 * @param extensionScanService - lists the extensions a spec uses.
 * @returns the pipeline method.
 */
export function createMigrateMethod(
  pipelineParts: IPipelineParts,
  buildService: BuildService,
  extensionScanService: ExtensionScanService,
): Pick<IStainlexCore, 'adopt' | 'migrate'> {
  const { childProcessService } = pipelineParts;
  const migrateModule = createMigrateModule(pipelineParts.configModule, {
    fileSystem: new NodeFileSystem(),
    gitRepositoryService: new GitRepositoryService(childProcessService, 'git'),
    gitBranchService: new GitBranchService(childProcessService, 'git'),
  });
  const migrateCommandService = new MigrateCommandService({
    buildService,
    migrateModule,
    migrateWriteService: new MigrateWriteService(migrateModule.migrationRewriteService),
    openapiModule: pipelineParts.openapiModule,
    diagnosticsModule: pipelineParts.diagnosticsModule,
    extensionScanService,
    workspaceRelativePathService: pipelineParts.workspaceRelativePathService,
  });
  return {
    adopt: (request) => migrateCommandService.adopt(request),
    migrate: (request) => migrateCommandService.migrate(request),
  };
}
