/**
 * One entry of a server's `variables` map: the value a `{name}` in the server URL takes.
 */
export interface IOpenApiServerVariable {
  /** The value used when none is supplied. Required by OpenAPI. */
  default: string;
  /** The values the variable may take. */
  enum?: string[];
  /** A human-readable description of the variable. */
  description?: string;
}
