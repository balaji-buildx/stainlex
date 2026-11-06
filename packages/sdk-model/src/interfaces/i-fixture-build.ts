import type { IMethodModel } from './i-method-model.js';
import type { ISdkModelBuildContext } from './i-sdk-model-build-context.js';

/** A fixture's build context and one bound method of it, for specs of a method-mapping service. */
export interface IFixtureBuild {
  /** The build context over the fixture's spec and config. */
  context: ISdkModelBuildContext;
  /** The bound method the specs point an alias at. */
  retrieve: IMethodModel;
}
