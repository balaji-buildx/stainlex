import type { ISdkModel } from '@stainlex/sdk-model';

import type { IGoModuleIdentity } from './i-go-module-identity.js';
import type { IGoNamingContext } from './i-go-naming-context.js';

/**
 * What every file of one Go SDK is written from: the model, its module, and the values resolved
 * from it once.
 */
export interface IGoSdkContext extends IGoModuleIdentity {
  /** The SDK model. */
  model: ISdkModel;
  /** What every name of the SDK is resolved with: the model's casing and the surface written. */
  namingContext: IGoNamingContext;
  /** The header a generated (bannered) file starts with: `settings.file_header`, then the generated line. */
  header: string;
}
