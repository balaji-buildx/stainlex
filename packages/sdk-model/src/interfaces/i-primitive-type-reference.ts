import type { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IValueConstraintsModel } from './i-value-constraints-model.js';

/**
 * A scalar type, such as a string.
 */
export interface IPrimitiveTypeReference {
  /** The discriminant. */
  kind: TypeReferenceKind.primitive;
  /** Which scalar. */
  primitive: PrimitiveKind;
  /** The schema's `format`, for example `date-time`, or `null` when it has none. */
  format: string | null;
  /** The schema's bounds, lengths and pattern, or `null` when it states none of them. */
  constraints: IValueConstraintsModel | null;
  /** Whether `null` is also a valid value. */
  isNullable: boolean;
  /**
   * Whether this is the `unknown` a recursive schema that is not a model is cut to, where it recurs
   * (`Schema/RecursiveMustBeModel`; ruling D1-a). A test value has no valid derivation for it, so it
   * is left out with its nearest optional holder, or skips the test (F35). `false` for any other
   * scalar, `unknown` included.
   */
  isRecursionCut: boolean;
}
