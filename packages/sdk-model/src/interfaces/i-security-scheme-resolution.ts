import type { IOpenApiSecurityScheme } from '@stainlex/openapi';

/**
 * The security schemes a build reads, resolved once from the spec and the config (F11).
 */
export interface ISecuritySchemeResolution {
  /** The valid schemes by name. A scheme the config replaced carries no `x-stainless-auth` of the spec's. */
  schemes: ReadonlyMap<string, IOpenApiSecurityScheme>;
  /** The names that were written but are not valid, so were skipped (`Security/SchemeNotValid`). */
  skippedNames: ReadonlySet<string>;
}
