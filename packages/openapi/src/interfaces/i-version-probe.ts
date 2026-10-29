/**
 * The version fields of a spec, before it is known to be a supported one.
 *
 * @remarks
 * Both may be numbers, because YAML reads an unquoted `swagger: 2.0` as the number `2` and
 * `openapi: 3.0` as the number `3`.
 */
export interface IVersionProbe {
  openapi?: string | number;
  swagger?: string | number;
}
