import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';

/** An object with nothing in it: what an `allOf` entry that adds nothing contributes. */
export const emptyObject: IObjectTypeReference = {
  kind: TypeReferenceKind.object,
  properties: [],
  additionalProperties: null,
  isClosed: false,
  composedModels: [],
  unmergedTypes: [],
  objectConstraints: null,
  isNullable: false,
  description: null,
  nestedName: null,
  isEmptyObject: false,
  namingOverrides: [],
  hasArraySuffix: false,
};
