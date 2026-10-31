import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IUnionVariantModel } from './i-union-variant-model.js';

/**
 * One of several types: a `oneOf` or an `anyOf` with two or more non-null variants (F7).
 *
 * @remarks
 * A `oneOf` or `anyOf` of one schema and `{type: 'null'}` is never a union: it is that schema made
 * nullable.
 */
export interface IUnionTypeReference {
  /** The discriminant. */
  kind: TypeReferenceKind.union;
  /** The variants, in the order the spec lists them, without the `null` one. */
  variants: readonly IUnionVariantModel[];
  /** The `discriminator.propertyName`, or `null` when the union has no discriminator. */
  discriminatorProperty: string | null;
  /** Whether `null` is also a valid value: the schema's own nullability, or a `null` variant. */
  isNullable: boolean;
}
