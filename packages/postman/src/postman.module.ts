import type { IPostmanModule } from './interfaces/i-postman-module.js';
import type { IPostmanModuleParts } from './interfaces/i-postman-module-parts.js';
import { PostmanAuthService } from './services/postman-auth.service.js';
import { PostmanCollectionService } from './services/postman-collection.service.js';
import { PostmanCollectionAssemblerService } from './services/postman-collection-assembler.service.js';
import { PostmanConverterSetupService } from './services/postman-converter-setup.service.js';
import { PostmanEnvironmentService } from './services/postman-environment.service.js';
import { PostmanIdentityService } from './services/postman-identity.service.js';
import { PostmanMethodIndexService } from './services/postman-method-index.service.js';
import { PostmanRequestMatchService } from './services/postman-request-match.service.js';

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
  const requestMatchService = new PostmanRequestMatchService();
  const collectionService = new PostmanCollectionService(parts, {
    methodIndex: new PostmanMethodIndexService(requestMatchService),
    requestMatch: requestMatchService,
    assembler: new PostmanCollectionAssemblerService(),
    auth: new PostmanAuthService(),
    environment: new PostmanEnvironmentService(),
    identity: new PostmanIdentityService(),
  });
  return {
    setUpConverter: (listener) => converterSetupService.setUp(listener),
    generate: (request) => collectionService.generate(request),
  };
}
