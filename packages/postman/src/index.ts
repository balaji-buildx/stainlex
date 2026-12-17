/**
 * Entry point of `@stainlex/postman`, the Postman collection generator and pusher (F49).
 *
 * Exports `createPostmanModule`, which core's `postman.wiring.ts` calls, and the types of its parts.
 */
export { createPostmanModule } from './postman.module.js';
export type { IPostmanModule } from './interfaces/i-postman-module.js';
export type { IPostmanModuleParts } from './interfaces/i-postman-module-parts.js';
