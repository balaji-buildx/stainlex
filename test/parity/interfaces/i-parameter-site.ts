import type { IAdaptableOperation } from './i-adaptable-operation.js';

/**
 * A path item or operation that has its own parameter list, with where it sits.
 */
export interface IParameterSite {
  /** Where it sits, for example `get /v1/models`, for the run's log. */
  label: string;
  /** The path item or operation; its `parameters` is set. */
  owner: IAdaptableOperation;
}
