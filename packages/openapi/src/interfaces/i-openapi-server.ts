/**
 * One entry of the document's `servers` list.
 */
export interface IOpenApiServer {
  /** The base URL, which may hold `{variable}` templates. */
  url: string;
  /** A human-readable name for the server, such as `Production`. */
  description?: string;
}
