import type { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * A list whose elements all have one type.
 */
export interface IArrayTypeReference {
  /** The discriminant. */
  kind: TypeReferenceKind.array;
  /** The element type. */
  items: TypeReference;
  /** The fewest elements the list may hold, or `null` when the schema does not say (D41). */
  minItems: number | null;
  /** The most elements the list may hold, or `null` when the schema does not say (D41). */
  maxItems: number | null;
  /** Whether `null` is also a valid value for the list itself. */
  isNullable: boolean;
}
