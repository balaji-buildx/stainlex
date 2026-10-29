import type { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';

/**
 * A scalar type, such as a string.
 */
export interface IPrimitiveTypeReference {
  /** The discriminant. */
  kind: TypeReferenceKind.primitive;
  /** Which scalar. */
  primitive: PrimitiveKind;
  /** Whether `null` is also a valid value. */
  isNullable: boolean;
}
