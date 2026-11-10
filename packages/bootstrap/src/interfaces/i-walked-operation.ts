import type { IOpenApiOperation } from '@stainlex/openapi';

import type { OperationMethod } from '../constants/operation-method-order.constant.js';

/**
 * One operation of the spec, in the order `init` walks them.
 */
export interface IWalkedOperation {
  /** The path exactly as the spec writes it, for example `/v1/accounts/{id}`. */
  path: string;
  method: OperationMethod;
  operation: IOpenApiOperation;
}
