import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IModelTypeReference } from './i-model-type-reference.js';
import type { IPropertyModel } from './i-property-model.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * An inline object: a schema with properties that is not a declared model.
 *
 * @remarks
 * It has no name here. A target writer that needs one infers it from where the object is used
 * (F7, inferred names). An `allOf` is already merged in: its inline and undeclared entries'
 * properties are in `properties`, and its declared-model entries are in `composedModels` (F7).
 */
export interface IObjectTypeReference {
  /** The discriminant. */
  kind: TypeReferenceKind.object;
  /** The object's properties: the `allOf` entries' in `allOf` order, then the schema's own. */
  properties: readonly IPropertyModel[];
  /**
   * The type of the properties `properties` does not list, from `additionalProperties`: `unknown`
   * for `true`, `null` when it is absent or `false`. With no `properties`, the object is a map.
   */
  additionalProperties: TypeReference | null;
  /** The declared models an `allOf` composes into this object, in `allOf` order. */
  composedModels: readonly IModelTypeReference[];
  /** Whether `null` is also a valid value. */
  isNullable: boolean;
}
