import type { IOpenApiOperation, IOpenApiParameter, IOpenApiPathItem } from '@stainlex/openapi';

import type { HttpMethod } from '../enums/http-method.enum.js';
import type { IEndpointBody } from './i-endpoint-body.js';
import type { IResolvedSpecNode } from './i-resolved-spec-node.js';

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
  /** The operation itself, as the spec writes it. */
  operation: IOpenApiOperation;
  /** The JSON pointer of the operation, for example `/paths/~1accounts/post`. */
  specPointer: string;
  /**
   * The parameters: the path item's, each replaced in place by the operation's of the same name and
   * `in`, then the operation's others, in spec order, every `$ref` followed (ruling S6).
   */
  parameters: ReadonlyArray<IResolvedSpecNode<IOpenApiParameter>>;
  /** The request body, its `$ref` followed, or `null` when the operation has none. */
  requestBody: IEndpointBody | null;
  /**
   * The success response: the lowest `2xx` status it declares, or the `2XX` range, its `$ref`
   * followed; `null` when it declares none.
   */
  successResponse: IEndpointBody | null;
}
