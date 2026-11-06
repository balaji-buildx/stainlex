import type { IOpenApiSecurityScheme } from '@stainlex/openapi';

/**
 * One security scheme as written in the spec or the config, before it is checked (F11).
 */
export interface IWrittenSecurityScheme {
  /** The scheme's name. */
  name: string;
  /** The scheme, with an internal `$ref` already followed. */
  scheme: IOpenApiSecurityScheme;
  /** Whether it was written under `security_schemes` in the config, else in the spec. */
  isFromConfig: boolean;
}
