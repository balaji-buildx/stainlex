import type { JsonValue } from '@stainlex/config';

/**
 * The part of a schema or an operation that says it is deprecated (F6, F7, F8): both carry the
 * standard `deprecated` flag and `x-stainless-deprecation-message`.
 */
export interface IDeprecatableNode {
  /** Marks the node deprecated. */
  deprecated?: boolean;
  /** The message shown with `deprecated: true`. Plain JSON, because its kind is checked where it is read. */
  'x-stainless-deprecation-message'?: JsonValue;
}
