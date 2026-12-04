import { createConfigModule } from '@stainlex/config';
import {
  childProcessKillGraceMs,
  ChildProcessService,
  createStainlexCore,
  CryptoRandom,
  EnvService,
  SystemClock,
} from '@stainlex/core';
import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { createWriterKitModule } from '@stainlex/writer-kit';

import { createConformanceBuildServices } from '../../packages/core/src/build-pipeline.wiring.js';
import type { BuildService } from '../../packages/core/src/services/build.service.js';
import { WorkspaceRelativePathService } from '../../packages/core/src/services/workspace-relative-path.service.js';
import { createTargetModules } from '../../packages/core/src/target-build.wiring.js';
import { pythonTarget } from '../../packages/targets/python/src/constants/python-target.constant.js';

/**
 * Builds the build service the M7 Python parity proof (task 634) writes each new SDK with: the
 * Python build service of `createConformanceBuildServices`, the per-writer pipelines core gives
 * `conformance`, wired as `createStainlexCore` wires them.
 *
 * @remarks
 * - The Python writer is `releaseState` preview, so `stainlex build` skips it with
 *   `Config/NotYetHonoured` ("the python target has no writer yet") and writes no Python SDK (ON-22).
 *   `conformance` is the route ON-22 itself takes for a preview writer, and this is literally that
 *   route. It runs the same source stages as `build`, so the unhonoured-key report and every refusal
 *   are the product's own; only the shipped set differs (Python, not TypeScript).
 * - The generator version is the one core reports, so nothing here re-reads its manifest.
 * - **Removed by task 520.** Once the Python writer ships, the Python proof builds through the CLI,
 *   as the TypeScript proof does, and this file is deleted.
 *
 * @returns the build service whose shipped target is Python alone.
 * @throws Error when core registers no Python writer.
 */
export function createPythonBuildService(): BuildService {
  const clock = new SystemClock();
  const random = new CryptoRandom();
  const { yamlSourceService } = createSourcePositionsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
  const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
    openapiModule,
    configModule,
  );
  const { writers } = createTargetModules(modelNamingService);
  const buildServices = createConformanceBuildServices(
    {
      configModule,
      openapiModule,
      diagnosticsModule: createDiagnosticsModule(),
      sdkModelBuilderService,
      writerKitModule: createWriterKitModule(writers, random),
      childProcessService: new ChildProcessService(new EnvService(), childProcessKillGraceMs),
      workspaceRelativePathService: new WorkspaceRelativePathService(),
      generatorVersion: createStainlexCore({ clock, random }).version,
      clock,
    },
    writers,
  );
  const pythonBuildService = buildServices.get(pythonTarget);
  if (pythonBuildService === undefined) {
    throw new Error('core registers no Python writer, so no Python build service exists');
  }
  return pythonBuildService;
}
