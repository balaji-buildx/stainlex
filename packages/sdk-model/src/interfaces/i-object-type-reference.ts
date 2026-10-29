import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IPropertyModel } from './i-property-model.js';

/**
 * An inline object: a schema with properties that is not a declared model.
 *
 * @remarks
 * It has no name here. A target writer that needs one infers it from where the object is used
 * (F7, inferred names).
 */
export interface IObjectTypeReference {
  /** The discriminant. */
  kind: TypeReferenceKind.object;
  /** The object's properties, in the order the spec lists them. */
  properties: readonly IPropertyModel[];
  /** Whether `null` is also a valid value. */
  isNullable: boolean;
}
