import type { IPostmanConverterSetupListener } from './i-postman-converter-setup-listener.js';
import type { IPostmanConverterSetupOutcome } from './i-postman-converter-setup-outcome.js';
import type { IPostmanPushOutcome } from './i-postman-push-outcome.js';
import type { IPostmanPushRequest } from './i-postman-push-request.js';

/**
 * What `IStainlexCore.postman` exposes (F49, design §2.4).
 *
 * @remarks
 * `setUpConverter` and `push` so far; `generate` joins with task 1408.
 */
export interface IPostmanModule {
  /**
   * Installs the pinned converter into the stainlex cache (`postman setup`, design §2.5): the one Postman method that
   * fetches from the npm registry.
   *
   * @param listener - hears the registry before `npm ci` starts, so the CLI prints it first.
   * @returns the directory, the registry announced and whether it was already set up.
   * @throws PostmanConverterSetupFailedException (`Postman/ConverterSetupFailed`, exit 1) when it cannot; nothing is
   *   trusted after it.
   */
  setUpConverter(listener: IPostmanConverterSetupListener): Promise<IPostmanConverterSetupOutcome>;

  /**
   * Uploads the collection file `generate` wrote under `--out` into the user's Postman collection, merged with the
   * team's edits, or creates the collection with `--create` (`postman push`, design 2 §5.1). It never loads the spec,
   * the config or the converter.
   *
   * @param request - the flags and the key, after the front end's usage checks.
   * @returns the change report, and the collection `--create` made.
   * @throws PostmanApiKeyMissingException (`Postman/ApiKeyMissing`, exit 2), before any request.
   * @throws PostmanCollectionFileMissingException (`Postman/CollectionFileMissing`, exit 2): run `generate` first.
   * @throws PostmanCollectionFileAmbiguousException (`stainlex.postmanCollectionFile`, exit 2): several files.
   * @throws PostmanCollectionFileInvalidException (`Postman/CollectionFileInvalid`, exit 1), before any request.
   * @throws PostmanCollectionNotFoundException (`Postman/CollectionNotFound`, exit 1) without `--create`; the API
   *   client's `Postman/AccessDenied`, `Postman/RateLimited` and `Postman/RequestFailed` pass through.
   */
  push(request: IPostmanPushRequest): Promise<IPostmanPushOutcome>;
}
