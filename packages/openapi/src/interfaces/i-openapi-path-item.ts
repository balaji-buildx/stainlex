import type { IOpenApiOperation } from './i-openapi-operation.js';
import type { IOpenApiParameter } from './i-openapi-parameter.js';

/**
 * One entry of `paths`: its shared parameters and one optional operation per HTTP method.
 */
export interface IOpenApiPathItem {
  parameters?: IOpenApiParameter[];
  get?: IOpenApiOperation;
  put?: IOpenApiOperation;
  post?: IOpenApiOperation;
  delete?: IOpenApiOperation;
  options?: IOpenApiOperation;
  head?: IOpenApiOperation;
  patch?: IOpenApiOperation;
  trace?: IOpenApiOperation;
}

/** The keys of a path item that hold an operation, one per HTTP method. */
export type OperationMethod = Exclude<keyof IOpenApiPathItem, 'parameters'>;
