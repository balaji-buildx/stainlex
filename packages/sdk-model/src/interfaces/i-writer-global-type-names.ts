/**
 * The global generic types a target writer names, unqualified, inside the members of the types it
 * declares.
 */
export interface IWriterGlobalTypeNames {
  /** The list type, for example TypeScript's `Array`. */
  array: string;
  /** The string-keyed map type, for example TypeScript's `Record`. */
  map: string;
}
