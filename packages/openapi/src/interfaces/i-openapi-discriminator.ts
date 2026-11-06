/**
 * A schema's `discriminator`: the property whose value selects a `oneOf` or `anyOf` variant.
 *
 * @remarks
 * `mapping` is a lookup only: each value is a reference or a bare component name. Nothing iterates
 * it into output, so its key order cannot reach the SDK (P3).
 */
export interface IOpenApiDiscriminator {
  /** The property every variant carries, for example `type`. */
  propertyName?: string;
  /** Discriminator value to variant, as a `$ref` or a bare schema name. */
  mapping?: Record<string, string>;
}
