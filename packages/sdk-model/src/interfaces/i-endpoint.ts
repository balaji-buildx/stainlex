import type { IOpenApiOperation, IOpenApiPathItem } from '@stainlex/openapi';

import type { HttpMethod } from '../enums/http-method.enum.js';

/**
 * One spec endpoint: an operation together with the verb and path that address it.
 */
export interface IEndpoint {
  /** The operation's HTTP method. */
  httpMethod: HttpMethod;
  /** The path template, for example `/accounts/{account_id}`. */
  path: string;
  /** The endpoint written as a config shorthand, `"<verb> <path>"`. Unique within a spec. */
  key: string;
  /** The path item, whose shared parameters the operation inherits. */
  pathItem: IOpenApiPathItem;
  /** The operation itself. */
  operation: IOpenApiOperation;
}
