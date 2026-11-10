import type { IOpenApiServerVariable } from './i-openapi-server-variable.js';

/**
 * One entry of the document's `servers` list.
 */
export interface IOpenApiServer {
  /** The base URL, which may hold `{variable}` templates. */
  url: string;
  /** A human-readable name for the server, such as `Production`. */
  description?: string;
  /** The values of the URL's `{variable}` templates, by variable name. */
  variables?: Record<string, IOpenApiServerVariable>;
}
