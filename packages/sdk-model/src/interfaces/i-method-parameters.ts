import type { IParameterModel } from './i-parameter-model.js';

/**
 * The parameters built for one method, with the name of the one that holds a body that is not an
 * object (F6).
 */
export interface IMethodParameters {
  /** Every parameter, positional ones first in argument order, then the rest in spec order. */
  parameters: IParameterModel[];
  /** The body parameter's name when the body is not an object, else `null`. */
  bodyParameterName: string | null;
}
