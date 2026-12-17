import type { IPostmanConverterSetupListener } from './i-postman-converter-setup-listener.js';
import type { IPostmanConverterSetupOutcome } from './i-postman-converter-setup-outcome.js';

/**
 * What `IStainlexCore.postman` exposes (F49, design §2.4).
 *
 * @remarks
 * `setUpConverter` is the first member; `generate` and `push` join it task by task.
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
}
