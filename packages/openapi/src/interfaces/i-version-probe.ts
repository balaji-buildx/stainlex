/**
 * The version fields of a spec, before it is known to be a supported one.
 *
 * @remarks
 * `openapi` and `swagger` may be numbers, because YAML reads an unquoted `swagger: 2.0` as the
 * number `2` and `openapi: 3.0` as the number `3`. `swaggerVersion` is the field of a Swagger 1.x
 * resource listing, which stainlex does not read.
 */
export interface IVersionProbe {
  openapi?: string | number;
  swagger?: string | number;
  swaggerVersion?: string | number;
}
