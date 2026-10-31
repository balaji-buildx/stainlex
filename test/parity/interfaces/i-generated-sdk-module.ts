import type { IGeneratedClient } from './i-generated-client.js';
import type { IGeneratedClientOptions } from './i-generated-client-options.js';

/**
 * The generated SDK's compiled entry point, `dist/index.js`.
 */
export interface IGeneratedSdkModule {
  /**
   * The client class, exported as the default, as Stainless SDKs export it. With no options it reads
   * its environment variables.
   */
  default: new (options?: IGeneratedClientOptions) => IGeneratedClient;
}
