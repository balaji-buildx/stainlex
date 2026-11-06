import type { SdkToFile } from './i-sdk-module';

/**
 * What a call needs from beyond the scenario: the SDK's `toFile` and the run's folder. Unconfirmed
 * name.
 */
export interface ICallEnvironment {
  /** The SDK's `toFile`, read from its entry module; `undefined` when the SDK exports none. */
  toFile: SdkToFile | undefined;
  /** `runs/<key>/`, the folder of the run's input file, where `downloadToFile` writes. */
  runDirectory: string;
}
