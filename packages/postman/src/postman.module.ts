import type { IPostmanModule } from './interfaces/i-postman-module.js';
import type { IPostmanModuleParts } from './interfaces/i-postman-module-parts.js';
import { PostmanCollectionMergeService } from './services/postman-collection-merge.service.js';
import { PostmanCollectionSchemaService } from './services/postman-collection-schema.service.js';
import { PostmanConverterSetupService } from './services/postman-converter-setup.service.js';
import { PostmanPushService } from './services/postman-push.service.js';
import { PostmanRequestMatchService } from './services/postman-request-match.service.js';
import { PostmanRequestMergeService } from './services/postman-request-merge.service.js';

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
  const pushService = new PostmanPushService(
    parts.httpRequester,
    parts.timer,
    new PostmanCollectionSchemaService(),
    new PostmanCollectionMergeService(
      requestMatchService,
      new PostmanRequestMergeService(requestMatchService),
    ),
  );
  return {
    setUpConverter: (listener) => converterSetupService.setUp(listener),
    push: (request) => pushService.push(request),
  };
}
