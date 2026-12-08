import type { ArrayFormat, IMethodModel, IParameterModel } from '@stainlex/sdk-model';

import type { IPythonArgument } from './i-python-argument.js';
import type { IPythonTypeScope } from './i-python-type-scope.js';

/**
 * What reading how a method sends its body needs: the method, its parameters and keyword arguments,
 * the SDK's multipart array format and the scope that names the subject on a refusal. Unconfirmed
 * name.
 */
export interface IUploadBodySource {
  /** The method. */
  method: IMethodModel;
  /** Its parameters, not excluded from Python. */
  parameters: readonly IParameterModel[];
  /** Its keyword arguments, in signature order. */
  keywordArguments: readonly IPythonArgument[];
  /** How the SDK writes an array into a multipart body. */
  arrayFormat: ArrayFormat;
  /** The scope that names the subject on a refusal. */
  scope: IPythonTypeScope;
}
