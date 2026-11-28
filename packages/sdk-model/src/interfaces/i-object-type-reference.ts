import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IModelTypeReference } from './i-model-type-reference.js';
import type { INamingOverrideModel } from './i-naming-override-model.js';
import type { INestedTypeNameModel } from './i-nested-type-name-model.js';
import type { IObjectConstraintsModel } from './i-object-constraints-model.js';
import type { IPropertyModel } from './i-property-model.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * An inline object: a schema with properties that is not a declared model.
 *
 * @remarks
 * An object nested as a property (directly, or as an array item) in a named type that is written
 * as an interface (a model, a params type, a response type) carries its inferred name in
 * `nestedName`; any other inline object has none and is written inline. An `allOf` is already merged in: its inline and undeclared entries'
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
  /**
   * Whether `additionalProperties: false` closes the object: on its own schema, or on an `allOf` entry
   * merged into it, which closes the object to the names that entry declares and so, at least, to
   * the names `properties` lists (D3 I3). Read so a target can tell whether a value with a property
   * the object does not declare is refused; the written types do not change with it.
   */
  isClosed: boolean;
  /** The declared models an `allOf` composes into this object, in `allOf` order. */
  composedModels: readonly IModelTypeReference[];
  /**
   * The parts no object can merge, in spec order: an `allOf` entry whose type is not an object (a
   * union, an enum, a constant, a scalar or an array), and a `oneOf` or `anyOf` beside the object's
   * own fields. A writer that cannot express the intersection refuses them, so none is dropped.
   */
  unmergedTypes: readonly TypeReference[];
  /**
   * What its schema says of its properties as a whole (`minProperties`, `not`, required names no
   * property declares, alternative required sets), or `null` when it says none of them.
   */
  objectConstraints: IObjectConstraintsModel | null;
  /** Whether `null` is also a valid value. */
  isNullable: boolean;
  /**
   * The object schema's own `description`, or `null` when it has none: for an object reached
   * through a `$ref` to a schema that is not a declared model, the referenced schema's. A target
   * that writes the object as a class of its own documents the class with it (F22, task 432).
   */
  description: string | null;
  /**
   * `x-stainless-empty-object`: an object deliberately without properties, not an unknown type
   * (F19, M1b).
   */
  isEmptyObject: boolean;
  /**
   * Its `<Parent><Property>` name when it is nested in a named type (F7), or `null` when it is
   * written inline: a map, an object in a union, an array response's item, or a property whose name
   * cannot start a type.
   */
  nestedName: INestedTypeNameModel | null;
  /**
   * `x-stainless-typescript-use-array-suffix` on its schema: as an array's item, its nested name is
   * the property's singular plus `Item` (`requests` gives `RequestItem`; Cloudflare's
   * `Request.RequestItem`, erratum 33-R2). Kept for SDKs that already export such names.
   */
  hasArraySuffix: boolean;
  /**
   * The `x-stainless-naming` overrides of the schema it is typed from, in the order the spec writes
   * them (F7, F8; erratum 33-R1). Every target's entries are carried (D31); each writer acts on its
   * own, or refuses them. Empty for the root of a declared model's type, whose model carries them.
   */
  namingOverrides: readonly INamingOverrideModel[];
}
