import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';

/**
 * A use of a declared model, by name.
 *
 * @remarks
 * A reference, never a copy, so every method that uses the schema shares one type (F7) and a
 * recursive model is a graph edge rather than an infinite expansion.
 */
export interface IModelTypeReference {
  /** The discriminant. */
  kind: TypeReferenceKind.model;
  /** The model's type name, as `IModelDefinition.name` spells it, for example `Account`. */
  name: string;
  /** Whether `null` is also a valid value. */
  isNullable: boolean;
}
