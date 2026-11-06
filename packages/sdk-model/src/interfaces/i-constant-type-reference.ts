import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';

/**
 * A type with exactly one value: a 3.1 `const`, or a one-member enum marked `x-stainless-const`
 * (F7).
 *
 * @remarks
 * Stainless fills in only the constants marked `x-stainless-const` ({@link isAutoFilled}); a 3.1
 * `const` and an unmarked one-member enum are values the caller passes (F7, F19).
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
  /**
   * `x-stainless-const` on the one-member enum: the SDK fills a required or soft-required
   * parameter of this type in, and leaves it out of the signature (F19). `false` for a 3.1 `const`.
   */
  isAutoFilled: boolean;
}
