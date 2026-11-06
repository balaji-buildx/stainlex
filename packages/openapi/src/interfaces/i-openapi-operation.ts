import type { JsonValue } from '@stainlex/config';

import type { IOpenApiParameter } from './i-openapi-parameter.js';
import type { IOpenApiRequestBody } from './i-openapi-request-body.js';
import type { IOpenApiResponse } from './i-openapi-response.js';
import type { OpenApiSecurityRequirement } from './i-openapi-security-requirement.js';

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
  /**
   * The operation's own security requirements, which replace the document's; an empty list means
   * none apply (F11).
   */
  security?: OpenApiSecurityRequirement[];
  /** Keyed by status code or `default`. `x-` extension keys are dropped on read. */
  responses?: Record<string, IOpenApiResponse>;
  /**
   * Binds the operation to a resource method from the spec side: `<resource>.<method>`, or an
   * object with that `path` and method keys (F8, F6). Plain JSON, because its shape is checked where
   * it is read; so are the extensions below.
   */
  'x-stainless-method'?: JsonValue;
  /**
   * The message shown with `deprecated: true` (F8, F6). Plain JSON, because its kind is checked where
   * it is read.
   */
  'x-stainless-deprecation-message'?: JsonValue;
  /** Hand-written snippets for the API docs, by language (F8, F36). */
  'x-stainless-snippets'?: JsonValue;
  /** Custom examples: a title, per-language requests and a response, or a list of them (F8, F45). */
  'x-stainless-examples'?: JsonValue;
  /** Per-language name overrides: language, then name category, then name (F8, F7). */
  'x-stainless-naming'?: JsonValue;
}
