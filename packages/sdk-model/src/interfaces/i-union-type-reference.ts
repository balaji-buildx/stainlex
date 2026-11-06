import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { INamingOverrideModel } from './i-naming-override-model.js';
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
  /**
   * Whether a value must match exactly one variant: `true` for a `oneOf`, `false` for an `anyOf`
   * (T8a). A union normalizer V1 merges a `$ref`'d union into is exclusive when either union is, the
   * stricter of the two readings, so a value that satisfies it satisfies the spec as written. It
   * over-marks: of `oneOf[A, $ref anyOf[B, C]]`, a value matching B and C alone is valid but has no
   * exclusive variant once flattened, so it is marked ambiguous (D3 m6).
   */
  isExclusive: boolean;
  /** Whether `null` is also a valid value: the schema's own nullability, or a `null` variant. */
  isNullable: boolean;
  /**
   * The `x-stainless-naming` overrides of the schema it is typed from, in the order the spec writes
   * them (F7, F8; erratum 33-R1). Every target's entries are carried (D31); each writer acts on its
   * own, or refuses them. Empty for the root of a declared model's type, whose model carries them.
   */
  namingOverrides: readonly INamingOverrideModel[];
}
