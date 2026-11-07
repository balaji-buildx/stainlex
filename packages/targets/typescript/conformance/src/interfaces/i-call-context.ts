import type { IRunEnvironment } from './i-run-environment';
import type { SdkToFile } from './i-sdk-module';

/**
 * What a call needs from beyond the scenario: the SDK's `toFile`, the run's folder and the SDK module
 * importer. Unconfirmed name.
 */
export interface ICallContext extends IRunEnvironment {
  /** The SDK's `toFile`, read from its entry module; `undefined` when the SDK exports none. */
  toFile: SdkToFile | undefined;
}
