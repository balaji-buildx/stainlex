/**
 * How one term renders in each casing: a `custom_casings` casing config (F7).
 *
 * @remarks
 * Every field is optional: a casing the entry does not give keeps the generator's default.
 */
export interface ICasingConfig {
  /** The term in snake_case, for example `acme`. */
  readonly snake?: string;
  /** The term in PascalCase, for example `ACME`. */
  readonly pascal?: string;
  /** The term as spaced Capital Words, for example `ACME`. */
  readonly capital?: string;
  /** The term in camelCase, for example `acme`. */
  readonly camel?: string;
}
