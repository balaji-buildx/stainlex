import type { IUnionVariantModel } from '@stainlex/sdk-model';

/**
 * One v1 union interface the writer declares: a response union (`…Union`, registered with
 * `apijson.RegisterUnion`) or the params form of a declared union model (`…UnionParam`).
 */
export interface IGoV1Union {
  /** The interface's name, for example `CardStatusUnion` or `AmountUnionParam`. */
  name: string;
  /** The schema's description, the first paragraph of the interface's doc comment, or `null`. */
  description: string | null;
  /** The variants the interface is satisfied by, in spec order, without those excluded from Go. */
  variants: readonly IUnionVariantModel[];
  /** Whether it is the params form (`…UnionParam`), which is declared without a registration. */
  isParam: boolean;
}
