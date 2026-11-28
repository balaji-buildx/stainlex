import type { ISdkModelModule } from '@stainlex/sdk-model';
import { createMigrateModule } from '@stainlex/migrate';
import { createMockServerModule } from '@stainlex/mock-server';
import { GitBranchService, GitRepositoryService } from '@stainlex/repo';
import type { YamlSourceService } from '@stainlex/source-positions';
import { NodeFileSystem } from '@stainlex/writer-kit';

import { baselineCheckOutputLimitChars } from './constants/baseline-check-output-limit.constant.js';
import { checkCommandTimeoutMs } from './constants/check-command-timeout.constant.js';
import type { IPipelineParts } from './interfaces/i-pipeline-parts.js';
import type { IStainlexCore } from './interfaces/i-stainlex-core.js';
import { AdoptionInputService } from './services/adoption-input.service.js';
import type { BuildService } from './services/build.service.js';
import { MigrateCommandService } from './services/migrate-command.service.js';
import { EnvService } from './services/env.service.js';
import { MigrateWriteService } from './services/migrate-write.service.js';
import { ToolchainService } from './services/toolchain.service.js';

/**
 * Binds `migrate` and `adopt` to `MigrateCommandService`, over the migrate module and the build's source
 * stages.
 *
 * @param pipelineParts - the shared config, openapi and diagnostics modules and path service.
 * @param buildService - runs the source stages the report's findings come from.
 * @param sdkModelModule - the SDK model's services, whose extension scan lists the extensions a spec uses.
 * @param yamlSourceService - parses `adopt`'s exported transformed spec.
 * @returns the pipeline method.
 */
export function createMigrateMethod(
  pipelineParts: IPipelineParts,
  buildService: BuildService,
  sdkModelModule: ISdkModelModule,
  yamlSourceService: YamlSourceService,
): Pick<IStainlexCore, 'adopt' | 'migrate'> {
  const { childProcessService } = pipelineParts;
  const gitRepositoryService = new GitRepositoryService(childProcessService, 'git');
  const envService = new EnvService();
  const toolchain = new ToolchainService(envService);
  const migrateModule = createMigrateModule(
    pipelineParts.configModule,
    {
      fileSystem: new NodeFileSystem(),
      gitRepositoryService,
      gitBranchService: new GitBranchService(childProcessService, 'git'),
    },
    pipelineParts.clock,
    {
      processRunner: childProcessService,
      toolchain,
      mockServer: createMockServerModule(childProcessService, () =>
        toolchain.resolveModulesDirectory(),
      ).mockServer,
      limits: { timeoutMs: checkCommandTimeoutMs, outputLimitChars: baselineCheckOutputLimitChars },
      inheritedPythonPath: envService.resolveProcessEnvironment().PYTHONPATH ?? null,
    },
  );
  const migrateCommandService = new MigrateCommandService({
    adoptionInputService: new AdoptionInputService({
      buildService,
      openapiModule: pipelineParts.openapiModule,
      yamlSourceService,
      gitRepositoryService,
    }),
    buildService,
    migrateModule,
    migrateWriteService: new MigrateWriteService(migrateModule.migrationRewriteService),
    openapiModule: pipelineParts.openapiModule,
    diagnosticsModule: pipelineParts.diagnosticsModule,
    extensionScanService: sdkModelModule.extensionScanService,
    workspaceRelativePathService: pipelineParts.workspaceRelativePathService,
  });
  return {
    adopt: (request) => migrateCommandService.adopt(request),
    migrate: (request) => migrateCommandService.migrate(request),
  };
}
