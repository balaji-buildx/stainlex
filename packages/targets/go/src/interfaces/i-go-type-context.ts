import type { ISdkModel } from '@stainlex/sdk-model';

import type { IGoNamingContext } from './i-go-naming-context.js';

/**
 * What a Go type is resolved against: the SDK model, whose declared models a reference names, and
 * the naming context its names are written with. The shape finder has it before the module path
 * resolves; every file writer has it as part of `IGoSdkContext`.
 */
export interface IGoTypeContext {
  /** The SDK model. */
  model: ISdkModel;
  /** What every name of the SDK is resolved with: the model's casing and the surface written. */
  namingContext: IGoNamingContext;
  /**
   * Whether the declarations are written inside package `shared`, where a `$shared` model is named
   * bare; elsewhere it is `shared.<Name>`. Absent in every root-package file.
   */
  isSharedPackage?: boolean;
}
