import type { IOpenApiOperation, OperationMethod } from '@stainlex/openapi';

/**
 * One operation of the spec, in the order `init` walks them.
 */
export interface IWalkedOperation {
  /** The path exactly as the spec writes it, for example `/v1/accounts/{id}`. */
  path: string;
  method: OperationMethod;
  operation: IOpenApiOperation;
}
