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

/**
 * Builds the build service the M7 Python and Go parity proofs (tasks 634 and 635) write each new SDK
 * with: the target's build service of `createConformanceBuildServices`, the per-writer pipelines
 * core gives `conformance`, wired as `createStainlexCore` wires them.
 *
 * @remarks
 * - The Python and Go writers are `releaseState` preview, so `stainlex build` skips each with
 *   `Config/NotYetHonoured` ("the <target> target has no writer yet") and writes no SDK (ON-22).
 *   `conformance` is the route ON-22 itself takes for a preview writer, and this is literally that
 *   route. It runs the same source stages as `build`, so the unhonoured-key report and every refusal
 *   are the product's own; only the shipped set differs (the one target, not TypeScript).
 * - The generator version is the one core reports, so nothing here re-reads its manifest.
 * - **Removed when the writers ship** (task 520 for Python). Once a writer ships, its proof builds
 *   through the CLI, as the TypeScript proof does; when neither is preview, this file is deleted.
 *
 * @param target - the preview target, as its writer names it (`python`, `go`).
 * @returns the build service whose shipped target is that target alone.
 * @throws Error when core registers no writer for the target.
 */
export function createPreviewBuildService(target: string): BuildService {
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
  const buildService = buildServices.get(target);
  if (buildService === undefined) {
    throw new Error(`core registers no ${target} writer, so no ${target} build service exists`);
  }
  return buildService;
}
