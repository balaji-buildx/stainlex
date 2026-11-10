import type { IClientModel } from './i-client-model.js';

/**
 * How the SDK-model diff reads one client-wide timeout or retry default.
 */
export interface ISdkClientDefaultReader {
  /** The model field it reads, for example `retryPolicy.maxRetries`. */
  field: string;
  /** The config key the value comes from. */
  configKeyPath: string;
  /** Reads the value from a client model. */
  read: (client: IClientModel) => number;
}
