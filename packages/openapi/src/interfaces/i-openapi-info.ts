/**
 * The `info` object of an OpenAPI document.
 */
export interface IOpenApiInfo {
  title: string;
  /**
   * Required by OpenAPI, but real Stainless specs omit it and Stainless builds them, so a missing
   * version is a Warning rather than a reason to stop (D28).
   */
  version?: string;
  description?: string;
}
