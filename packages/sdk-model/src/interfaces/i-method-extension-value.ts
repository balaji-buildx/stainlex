import type { IMethodConfig } from '@stainlex/config';

/**
 * One `x-stainless-method` value, checked: where it puts the method, and the method keys it sets
 * (F8).
 */
export interface IMethodExtensionValue {
  /** The method's dotted path as written, for example `accounts.cards.list` or `$client.health`. */
  path: string;
  /** The method keys of the mapping form, without `path`; empty for the string form. */
  declaration: IMethodConfig;
}
