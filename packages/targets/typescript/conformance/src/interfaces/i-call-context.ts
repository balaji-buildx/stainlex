import type { IConformanceNamePair } from './i-conformance-name-pair';
import type { IRunEnvironment } from './i-run-environment';
import type { SdkToFile } from './i-sdk-module';

/**
 * What a call needs from beyond the scenario: the SDK's `toFile`, the name map's request options, the
 * run's folder, the SDK module importer and the clock. Unconfirmed name.
 */
export interface ICallContext extends IRunEnvironment {
  /** The SDK's `toFile`, read from its entry module; `undefined` when the SDK exports none. */
  toFile: SdkToFile | undefined;
  /** The name map's request options, by which a call's options are mapped. */
  requestOptionNames: readonly IConformanceNamePair[];
}
