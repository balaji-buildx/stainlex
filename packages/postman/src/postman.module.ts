import type { IPostmanModule } from './interfaces/i-postman-module.js';
import type { IPostmanModuleParts } from './interfaces/i-postman-module-parts.js';

/**
 * Builds the Postman module from its parts (F49, design §2.4): the one entry core's `postman.wiring.ts` calls.
 *
 * @param parts - the bound ports and shared services the services read.
 * @returns the module `IStainlexCore.postman` exposes; its services are empty until later tasks add them.
 */
export function createPostmanModule(parts: IPostmanModuleParts): IPostmanModule {
  void parts;
  return { services: [] };
}
