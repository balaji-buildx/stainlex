import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';

/**
 * A type with exactly one value: a 3.1 `const`, or a one-member enum marked `x-stainless-const`
 * (F7).
 *
 * @remarks
 * Stainless fills a constant in for the caller (F7, F19), which is why a writer that cannot do so
 * yet refuses a required request parameter of this type.
 */
export interface IConstantTypeReference {
  /** The discriminant. */
  kind: TypeReferenceKind.constant;
  /** The one value. */
  value: string | number | boolean;
  /** Whether `null` is also a valid value. */
  isNullable: boolean;
  /**
   * `x-stainless-nominal` on the one-value enum a `const` is: a distinct type rather than an alias;
   * Go only today (F23).
   */
  isNominal: boolean;
}
