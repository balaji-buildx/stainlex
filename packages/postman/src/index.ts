/**
 * Entry point of `@stainlex/postman`, the Postman collection generator and pusher (F49).
 *
 * Exports `createPostmanModule`, which core's `postman.wiring.ts` calls, and the types of its parts.
 */
export { createPostmanModule } from './postman.module.js';
export type { IPostmanModule } from './interfaces/i-postman-module.js';
export type { IPostmanModuleParts } from './interfaces/i-postman-module-parts.js';
export type { IPostmanConverterSetupEnvironment } from './interfaces/i-postman-converter-setup-environment.js';
export type { IPostmanConverterSetupListener } from './interfaces/i-postman-converter-setup-listener.js';
export type { IPostmanConverterSetupOutcome } from './interfaces/i-postman-converter-setup-outcome.js';
export {
  npmCiArguments,
  pinnedConverterDirectory,
  pinnedConverterFileNames,
  pinnedConverterLockFileName,
  postmanConverterCacheFolder,
  postmanConverterMarkerName,
  postmanConverterVersion,
  seededConverterCachePath,
} from './constants/postman-converter-setup.constant.js';
export { computePinnedSetupKey } from './services/postman-converter-marker.function.js';
export { PostmanConverterSetupFailedException } from './exceptions/postman-converter-setup-failed.exception.js';
export type { ICollectionConverter } from './ports/collection-converter.port.js';
export { OpenApiToPostmanCollectionConverter } from './services/openapi-to-postman.collection-converter.js';
export { PostmanConversionFailedException } from './exceptions/postman-conversion-failed.exception.js';
export { PostmanConverterMissingException } from './exceptions/postman-converter-missing.exception.js';
export type { IPostmanApiModelLoad } from './interfaces/i-postman-api-model-load.js';
export type { IPostmanApiModelLoader } from './interfaces/i-postman-api-model-loader.js';
export type { IPostmanGenerateOutcome } from './interfaces/i-postman-generate-outcome.js';
export type { IPostmanGenerateRequest } from './interfaces/i-postman-generate-request.js';
export { PostmanIdentityService } from './services/postman-identity.service.js';
export { postmanIdNamespace } from './constants/postman-identity.constant.js';
export type { IPostmanCollectionFilesInput } from './interfaces/i-postman-collection-files-input.js';
export type { IPostmanMethodEntry } from './interfaces/i-postman-method-entry.js';
export type {
  IPostmanPairingScope,
  IPostmanRequestPairing,
  IPostmanRequestPairingResult,
} from './interfaces/i-postman-request-pairing.js';
export { PostmanMethodIndexService } from './services/postman-method-index.service.js';
export { PostmanRequestMatchService } from './services/postman-request-match.service.js';
export { PostmanEnvironmentNamesCollideException } from './exceptions/postman-environment-names-collide.exception.js';
