import type { IPostmanModule } from './interfaces/i-postman-module.js';
import type { IPostmanModuleParts } from './interfaces/i-postman-module-parts.js';
import { PostmanConverterSetupService } from './services/postman-converter-setup.service.js';

/**
 * Builds the Postman module from its parts (F49, design §2.4): the one entry core's `postman.wiring.ts` calls.
 *
 * @param parts - the bound ports and shared services the services read.
 * @returns the module `IStainlexCore.postman` exposes.
 */
export function createPostmanModule(parts: IPostmanModuleParts): IPostmanModule {
  const converterSetupService = new PostmanConverterSetupService(
    parts.processRunner,
    parts.toolchain,
    parts.converterSetupEnvironment,
  );
  return {
    setUpConverter: (listener) => converterSetupService.setUp(listener),
  };
}
