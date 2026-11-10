import type { IOpenApiComponents } from './i-openapi-components.js';
import type { IOpenApiInfo } from './i-openapi-info.js';
import type { IOpenApiPathItem } from './i-openapi-path-item.js';
import type { IOpenApiServer } from './i-openapi-server.js';
import type { OpenApiSecurityRequirement } from './i-openapi-security-requirement.js';

/**
 * An OpenAPI 3.0 or 3.1 document, as far as stainlex reads it.
 *
 * @remarks
 * A typed subset: `openapi`, `info`, `paths`, the 3.1 `webhooks`, `components.schemas`,
 * `components.securitySchemes`, `security` and `servers`. Keys outside it (`tags`, `x-*`) stay in the runtime
 * object but are not typed, and are added here when the feature that reads them ships. Paths keep
 * the order the user wrote them in.
 */
export interface IOpenApiDocument {
  /** The exact version string, for example `3.0.3`. */
  openapi: string;
  info: IOpenApiInfo;
  /**
   * Absent in a 3.1 document that has only `webhooks` or `components`. Keys beginning `x-` are
   * extensions, not paths, and are dropped on read.
   */
  paths?: Record<string, IOpenApiPathItem>;
  /**
   * The 3.1 top-level webhooks, by name, in the order the user wrote them: the operations a
   * `webhook_unwrap` method's events come from (F17). Read like `paths`, but an `x-` name is a
   * webhook. Always absent for a 3.0 document, which has no such field.
   */
  webhooks?: Record<string, IOpenApiPathItem>;
  components?: IOpenApiComponents;
  /** Document-wide security requirements. */
  security?: OpenApiSecurityRequirement[];
  /** The servers the API is served from, in the order the user wrote them. */
  servers?: IOpenApiServer[];
}
