import type { IParameterModel } from '@stainlex/sdk-model';

import type { IPythonArgument } from './i-python-argument.js';
import type { IPythonTypeScope } from './i-python-type-scope.js';
import type { IResourceMethodContext } from './i-resource-method-context.js';

/**
 * What reading a method's body and response needs besides the method. Unconfirmed name.
 */
export interface IMethodBodySource {
  /** The method's parameters, not excluded from Python. */
  parameters: readonly IParameterModel[];
  /** Its keyword arguments, in signature order. */
  keywordArguments: readonly IPythonArgument[];
  /** The written models, the array format and whether the method is the async twin's. */
  context: IResourceMethodContext;
  /** The scope that names the subject on a refusal. */
  scope: IPythonTypeScope;
}
