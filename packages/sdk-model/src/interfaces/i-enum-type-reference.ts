import type { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IEnumMemberModel } from './i-enum-member-model.js';
import type { INamingOverrideModel } from './i-naming-override-model.js';

/**
 * A scalar limited to the members an `enum` lists (F7).
 *
 * @remarks
 * Enums are open (F7, F19): a writer may type the members, but must not reject an unlisted value at
 * runtime. A `null` member is not a member: it makes the enum nullable.
 */
export interface IEnumTypeReference {
  /** The discriminant. */
  kind: TypeReferenceKind.enum;
  /** The scalar every member is. */
  primitive: PrimitiveKind;
  /** The members, in `enum` order, without `null`. */
  members: readonly IEnumMemberModel[];
  /** Whether `null` is also a valid value: the schema's own nullability, or a `null` member. */
  isNullable: boolean;
  /** `x-stainless-nominal`: a distinct type rather than an alias; Go only today (F23). */
  isNominal: boolean;
  /**
   * The `x-stainless-naming` overrides of the schema it is typed from, in the order the spec writes
   * them (F7, F8; erratum 33-R1). Every target's entries are carried (D31); each writer acts on its
   * own, or refuses them. Empty for the root of a declared model's type, whose model carries them.
   */
  namingOverrides: readonly INamingOverrideModel[];
}
