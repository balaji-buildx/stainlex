import type { IPostmanGenerateOutcome } from './i-postman-generate-outcome.js';
import type { IPostmanGenerateRequest } from './i-postman-generate-request.js';
import type { IPostmanConverterSetupListener } from './i-postman-converter-setup-listener.js';
import type { IPostmanConverterSetupOutcome } from './i-postman-converter-setup-outcome.js';

/**
 * What `IStainlexCore.postman` exposes (F49, design §2.4).
 *
 * @remarks
 * `setUpConverter` and `generate` so far; `push` joins with task 1410.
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
   * Writes the collection and its environment files under `--out`, or lists them under `--dry-run` (`postman
   * generate`, design §3.1). Offline: it never opens a socket.
   *
   * @param request - the build source, the `--out` directory and whether this is a dry run.
   * @returns the files, the request and folder counts, the endpoints not in the SDK and the findings; failing, with the
   *   build's diagnostics and nothing written, when the run stopped before the SDK model.
   * @throws PostmanConverterMissingException (`Postman/ConverterMissing`, exit 2) when `postman setup` has not run.
   * @throws PostmanConversionFailedException (`Postman/ConversionFailed`, exit 1) when the converter refuses the spec.
   */
  generate(request: IPostmanGenerateRequest): Promise<IPostmanGenerateOutcome>;
}
