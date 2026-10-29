import type { ISdkModel } from '@stainlex/sdk-model';

/**
 * What deriving a test value depends on besides the type: whether to fill optional fields, the SDK
 * model to look a referenced model up in, and the models already being filled.
 */
export interface ITestValueContext {
  /** Whether optional properties are filled as well as required ones. */
  includesOptional: boolean;
  /** The SDK model, to look a referenced model up. */
  model: ISdkModel;
  /** The models being filled, outermost first, which ends a model that contains itself. */
  modelsInProgress: readonly string[];
}
