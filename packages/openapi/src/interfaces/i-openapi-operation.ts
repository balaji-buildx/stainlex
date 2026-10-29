import type { IOpenApiParameter } from './i-openapi-parameter.js';
import type { IOpenApiRequestBody } from './i-openapi-request-body.js';
import type { IOpenApiResponse } from './i-openapi-response.js';

/**
 * One HTTP operation of a path item: the part of it the SDK model reads.
 */
export interface IOpenApiOperation {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  deprecated?: boolean;
  parameters?: IOpenApiParameter[];
  requestBody?: IOpenApiRequestBody;
  /** Keyed by status code or `default`. `x-` extension keys are dropped on read. */
  responses?: Record<string, IOpenApiResponse>;
}
