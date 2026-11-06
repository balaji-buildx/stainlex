/**
 * What an inline object is named after, when it is named (F7).
 */
export interface INestedNameSource {
  /** The name the object would have, before any clash is resolved. */
  name: string;
  /** Whether the name is a union variant's rather than a property's. */
  isVariant: boolean;
}
