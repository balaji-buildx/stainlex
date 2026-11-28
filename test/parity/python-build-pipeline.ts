import { readFileSync } from 'node:fs';

import { createConfigModule } from '@stainlex/config';
import {
  ChildProcessService,
  childProcessKillGraceMs,
  CryptoRandom,
  EnvService,
  SystemClock,
} from '@stainlex/core';
import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { createWriterKitModule } from '@stainlex/writer-kit';

import { createBuildPipeline } from '../../packages/core/src/build-pipeline.wiring.js';
import type { IPackageManifest } from '../../packages/core/src/interfaces/i-package-manifest.js';
import type { BuildService } from '../../packages/core/src/services/build.service.js';
import { WorkspaceRelativePathService } from '../../packages/core/src/services/workspace-relative-path.service.js';
import { createTargetModules } from '../../packages/core/src/target-build.wiring.js';
import {
  createOpenapiModule,
  NodeRemoteDocumentFetcher,
} from '../../packages/openapi/src/index.js';
import { createSdkModelModule } from '../../packages/sdk-model/src/index.js';
import { pythonTarget } from '../../packages/targets/python/src/constants/python-target.constant.js';

/**
 * Builds the build service the M7 Python parity proof (task 634) writes each new SDK with: core's own
 * build pipeline over the Python writer alone, wired as `createStainlexCore` wires its pipelines.
 *
 * @remarks
 * The Python writer is `releaseState` preview, so `stainlex build` skips it with
 * `Config/NotYetHonoured` ("the python target has no writer yet") and writes no Python SDK (ON-22;
 * task 520 promotes it). A one-writer pipeline is the route ON-22 itself takes for a preview writer:
 * `conformance` builds over `createConformanceBuildServices`, one `createBuildPipeline` per writer.
 * It runs the same source stages as `build`, so the unhonoured-key report and every refusal are the
 * product's own; only the shipped set differs (Python, not TypeScript). The route is this harness's
 * choice, not a user command.
 *
 * @returns the build service whose shipped target is Python alone.
 */
export function createPythonBuildService(): BuildService {
  const { yamlSourceService } = createSourcePositionsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
  const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
    openapiModule,
    configModule,
  );
  const { writers } = createTargetModules(modelNamingService);
  const pythonWriters = writers.filter(({ target }) => target === pythonTarget);
  const manifest = JSON.parse(
    readFileSync(new URL('../../packages/core/package.json', import.meta.url), 'utf8'),
  ) as IPackageManifest;
  return createBuildPipeline(
    {
      configModule,
      openapiModule,
      diagnosticsModule: createDiagnosticsModule(),
      sdkModelBuilderService,
      writerKitModule: createWriterKitModule(writers, new CryptoRandom()),
      childProcessService: new ChildProcessService(new EnvService(), childProcessKillGraceMs),
      workspaceRelativePathService: new WorkspaceRelativePathService(),
      generatorVersion: manifest.version,
      clock: new SystemClock(),
    },
    pythonWriters,
  ).buildService;
}
