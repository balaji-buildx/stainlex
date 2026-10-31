import type { RecordingProxy } from '../recording-proxy.js';
import type { IGeneratedSdkModule } from './i-generated-sdk-module.js';

/**
 * What the wire runner needs from the run's set-up.
 */
export interface IWireRunContext {
  /** The recording proxy both SDKs talk to. */
  proxy: RecordingProxy;
  /** The proxy's origin. */
  proxyBaseUrl: string;
  /** A closed local port, for the connection-error case. */
  unreachableBaseUrl: string;
  /** The generated SDK's compiled entry point, or `null` when the adapted build wrote no SDK. */
  generatedSdk: IGeneratedSdkModule | null;
}
