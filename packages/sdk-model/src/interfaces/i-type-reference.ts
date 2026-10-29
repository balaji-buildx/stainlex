import type { IArrayTypeReference } from './i-array-type-reference.js';
import type { IModelTypeReference } from './i-model-type-reference.js';
import type { IObjectTypeReference } from './i-object-type-reference.js';
import type { IPrimitiveTypeReference } from './i-primitive-type-reference.js';

/**
 * The type of a property, a parameter or a response, discriminated by `kind`.
 *
 * @remarks
 * Every variant carries `isNullable`, because OpenAPI nullability (`nullable: true`, or a 3.1
 * `[T, "null"]`) belongs to the schema, not to whichever property or parameter uses it.
 */
export type TypeReference =
  IPrimitiveTypeReference | IModelTypeReference | IArrayTypeReference | IObjectTypeReference;
