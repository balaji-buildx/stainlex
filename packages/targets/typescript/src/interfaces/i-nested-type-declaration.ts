import type { IObjectTypeReference } from '@stainlex/sdk-model';

/**
 * One nested type a namespace declares, with its dotted TypeScript path.
 */
export interface INestedTypeDeclaration {
  /** The path from the named root type, for example `Card.Merchant`. */
  path: string;
  /** The nested object, whose `nestedName` is set. */
  object: IObjectTypeReference;
}
