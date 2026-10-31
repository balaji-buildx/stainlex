import type { IAdaptableOperation } from './i-adaptable-operation.js';
import type { IAdaptableParameter } from './i-adaptable-parameter.js';

/**
 * One path of the spec, as the adaptations read it.
 */
export interface IAdaptablePathItem {
  /** Parameters shared by every operation of the path. */
  parameters?: IAdaptableParameter[];
  /** The `GET` operation. */
  get?: IAdaptableOperation;
  /** The `POST` operation. */
  post?: IAdaptableOperation;
  /** The `PUT` operation. */
  put?: IAdaptableOperation;
  /** The `PATCH` operation. */
  patch?: IAdaptableOperation;
  /** The `DELETE` operation. */
  delete?: IAdaptableOperation;
}
