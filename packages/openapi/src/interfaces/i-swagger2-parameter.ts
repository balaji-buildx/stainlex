import type { IJsonObject } from '@stainlex/config';

/**
 * A Swagger 2 parameter, followed through a `$ref` to `#/parameters/<name>` when it is one.
 */
export interface ISwagger2Parameter {
  /** The parameter object itself. */
  parameter: IJsonObject;
  /** Where the parameter object is written in the Swagger document, as pointer segments: its own entry, or the global parameter a `$ref` names. */
  segments: readonly string[];
  /** The parameter's position in the list that holds it. */
  index: number;
}
