import type { TypeReference } from '@stainlex/sdk-model';

/**
 * Something that holds a type whose inline objects a namespace declares: a property, a parameter
 * made a property, or a union a named type is.
 */
export interface INestedTypeHolder {
  /** The held type, whose named inline objects are declared, at every depth. */
  type: TypeReference;
  /** The pointer of the spec node that holds it, or `null` when there is none, which locates findings about its nested types. */
  specPointer: string | null;
}
