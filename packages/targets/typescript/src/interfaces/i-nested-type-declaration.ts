import type { IObjectTypeReference } from '@stainlex/sdk-model';

/**
 * One nested type a namespace declares, with its dotted TypeScript path and where it is written.
 */
export interface INestedTypeDeclaration {
  /** The path from the named root type, for example `Card.Merchant`. */
  path: string;
  /** The nested object, whose `nestedName` is set. */
  object: IObjectTypeReference;
  /** The pointer of the property that holds it, or `null` when there is none, which locates findings
   * about it. */
  specPointer: string | null;
}
