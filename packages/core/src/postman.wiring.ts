import { resolve } from 'node:path';

import { GlobalMonotonicClock, GlobalTimer, NodeHttpRequester } from '@stainlex/monitor';
import { createPostmanModule, type IPostmanModuleParts } from '@stainlex/postman';

import type { IPipelineParts } from './interfaces/i-pipeline-parts.js';
import type { IStainlexCore } from './interfaces/i-stainlex-core.js';
import { loadApiModel } from './monitor.wiring.js';
import type { BuildService } from './services/build.service.js';
import { EnvService } from './services/env.service.js';
import { ToolchainService } from './services/toolchain.service.js';

/**
 * Binds `postman` (F49, design §2.4): the Postman module over its ports, the shared services and the SDK-model loader
 * the monitor uses.
 *
 * @param pipelineParts - the one child-process service and diagnostics module.
 * @param buildService - builds the SDK model `generate` reads.
 * @returns the pipeline field.
 * @remarks
 * `postman setup` runs `npm ci` through the one `ChildProcessService`, so `stop` and `kill` reach it, with stainlex's
 * Node and the npm the toolchain resolves (`STAINLEX_TOOLCHAIN_NPM`); the converter directory and the registry come
 * from `EnvService` once, so setup writes where `generate` reads.
 */
export function createPostmanMethods(
  pipelineParts: IPipelineParts,
  buildService: BuildService,
): Pick<IStainlexCore, 'postman'> {
  const envService = new EnvService();
  const parts: IPostmanModuleParts = {
    httpRequester: new NodeHttpRequester(new GlobalMonotonicClock()),
    timer: new GlobalTimer(),
    diagnosticsModule: pipelineParts.diagnosticsModule,
    loadApiModel: { load: (source) => loadApiModel(buildService, source) },
    processRunner: pipelineParts.childProcessService,
    toolchain: new ToolchainService(envService),
    converterSetupEnvironment: {
      converterDirectory: resolve(envService.resolvePostmanConverterDirectory()),
      npmRegistry: envService.resolveNpmRegistry(),
    },
  };
  return { postman: createPostmanModule(parts) };
}
