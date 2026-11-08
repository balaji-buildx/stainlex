/**
 * The object form of a webhook-unwrap method's `discriminator` (F17): an OpenAPI discriminator
 * object.
 */
export interface IMethodDiscriminatorConfig {
  /** The property whose value tells the events apart, for example `type`. */
  readonly propertyName?: string;
  /** Discriminator value to event schema, as a `$ref` or a bare schema name. */
  readonly mapping?: Readonly<Record<string, string>>;
}
