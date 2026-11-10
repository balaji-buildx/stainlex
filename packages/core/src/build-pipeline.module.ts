import { createArtefactsModule, ReadmeBlockUnitService } from '@stainlex/artefacts';
import { createMockServerModule } from '@stainlex/mock-server';
import type { ModelNamingService } from '@stainlex/sdk-model';
import { createPythonModule } from '@stainlex/target-python';
import { createTypescriptModule } from '@stainlex/target-typescript';
import type { ITargetWriter, IWriterKitModule } from '@stainlex/writer-kit';

import { checkCommandTimeoutMs } from './constants/check-command-timeout.constant.js';
import type { IBuildParts } from './interfaces/i-build-parts.js';
import type { IBuildSourceParts } from './interfaces/i-build-source-parts.js';
import type { IPipelineParts } from './interfaces/i-pipeline-parts.js';
import type { ITargetBuildParts } from './interfaces/i-target-build-parts.js';
import type { ITargetCheckWiring } from './interfaces/i-target-check-wiring.js';
import type { ITargetModules } from './interfaces/i-target-modules.js';
import { BuildInputService } from './services/build-input.service.js';
import { BuildOutcomeService } from './services/build-outcome.service.js';
import { BuildSourceService } from './services/build-source.service.js';
import { BuildService } from './services/build.service.js';
import { ReadmeBlockCheckService } from './services/readme-block-check.service.js';
import { TargetBuildService } from './services/target-build.service.js';
import { TargetCheckService } from './services/target-check.service.js';
import type { WorkspaceRelativePathService } from './services/workspace-relative-path.service.js';

/**
 * Wires one build pipeline over a set of writers (ruling ON-22): the target builds and the build
 * service whose shipped targets they are.
 *
 * @param parts - what every pipeline shares.
 * @param writers - the writers this pipeline builds and treats as shipped: the shipped writers for
 *   `build`, `lint` and `watch`; for `conformance`, the run's target's writer alone, preview or not,
 *   so its driver runs against an SDK its writer built and the run reserves only its type names.
 * @returns the build service.
 */
export function createBuildPipeline(
  parts: IPipelineParts,
  writers: readonly ITargetWriter[],
): BuildService {
  const { configModule, openapiModule, generatorVersion } = parts;
  const targetBuildService = createTargetBuildService(
    writers,
    { generatorVersion, specPointerService: openapiModule.specPointerService },
    parts.writerKitModule,
    parts.checkWiring,
  );
  return createBuildService(
    { configModule, openapiModule, generatorVersion },
    {
      diagnosticsModule: parts.diagnosticsModule,
      sdkModelBuilderService: parts.sdkModelBuilderService,
      targetBuildService,
    },
    parts.workspaceRelativePathService,
    writers,
  );
}

/**
 * Creates the target packages and lists what the core registers of them.
 *
 * @param modelNamingService - the one model naming service, which every target cases names with.
 * @returns the writers and conformance drivers in registry order:
 *   TypeScript, then the Python walking skeleton (M4 task 325).
 */
export function createTargetModules(modelNamingService: ModelNamingService): ITargetModules {
  const typescriptModule = createTypescriptModule(modelNamingService);
  const pythonModule = createPythonModule(modelNamingService);
  return {
    writers: [typescriptModule.typeScriptWriter, pythonModule.pythonWriter],
    drivers: [typescriptModule.typeScriptConformanceDriver, pythonModule.pythonConformanceDriver],
  };
}

/**
 * Wires the target builds: the writers, the artefacts, the output writer and the target checks.
 *
 * @param writers - the registered writers, in registry order. Each gets the artefacts built from
 *   its own language profile, so each target gets exactly the artefacts its profile provides, in its
 *   own language (ruling ON-25).
 * @param targetParts - the version and the spec pointer service.
 * @param writerKitModule - the output file writer.
 * @param checkWiring - the check runner and the child-process service: every check command, the
 *   README block check's compiler and the mock server run through the one child-process service,
 *   so `stop` can kill them.
 * @returns the target build service.
 */
function createTargetBuildService(
  writers: readonly ITargetWriter[],
  targetParts: Pick<ITargetBuildParts, 'generatorVersion' | 'specPointerService'>,
  writerKitModule: IWriterKitModule,
  checkWiring: ITargetCheckWiring,
): TargetBuildService {
  const { checkCommandRunnerService, childProcessService } = checkWiring;
  return new TargetBuildService({
    ...targetParts,
    writerArtefacts: writers.map((writer) => ({
      writer,
      artefactsModule: createArtefactsModule(
        writer.languageProfile,
        targetParts.specPointerService,
      ),
    })),
    outputFileWriterService: writerKitModule.outputFileWriterService,
    targetCheckService: new TargetCheckService({
      checkCommandRunnerService,
      readmeBlockCheckService: new ReadmeBlockCheckService(
        new ReadmeBlockUnitService(),
        childProcessService,
        checkCommandRunnerService,
        checkCommandTimeoutMs,
      ),
      mockServer: createMockServerModule(childProcessService).mockServer,
    }),
  });
}

/**
 * Wires the pipeline runner and the source stages it runs first.
 *
 * @param sourceParts - the config and openapi modules and the version.
 * @param buildParts - the collector factory, the SDK-model builder and the target builds.
 * @param workspaceRelativePathService - builds each run's path scope; shared with the workspace
 *   commands.
 * @param writers - the registered writers: their targets are the shipped ones, and each reserves
 *   type names in its own idiom.
 * @returns the build service.
 */
function createBuildService(
  sourceParts: Omit<
    IBuildSourceParts,
    | 'workspaceRelativePathService'
    | 'buildInputService'
    | 'shippedTargets'
    | 'reservedTypeNamesByTarget'
  >,
  buildParts: Pick<
    IBuildParts,
    'diagnosticsModule' | 'sdkModelBuilderService' | 'targetBuildService'
  >,
  workspaceRelativePathService: WorkspaceRelativePathService,
  writers: readonly ITargetWriter[],
): BuildService {
  const buildInputService = new BuildInputService();
  return new BuildService({
    ...buildParts,
    buildSourceService: new BuildSourceService({
      ...sourceParts,
      shippedTargets: writers.map((writer) => writer.target),
      reservedTypeNamesByTarget: new Map(
        writers.map((writer) => [writer.target, writer.reservedTypeNames]),
      ),
      workspaceRelativePathService,
      buildInputService,
    }),
    workspaceRelativePathService,
    buildOutcomeService: new BuildOutcomeService(
      buildParts.diagnosticsModule,
      workspaceRelativePathService,
    ),
    buildInputService,
  });
}
