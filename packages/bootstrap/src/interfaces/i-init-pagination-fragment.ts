import type { IInitPaginationItems } from './i-init-pagination-items.js';
import type { IInitPaginationPurpose } from './i-init-pagination-purpose.js';

/**
 * One field of a proposed scheme's `request` or `response`: an OpenAPI-style property fragment with
 * its purpose (F13).
 */
export interface IInitPaginationFragment {
  /** The JSON type written for the field. */
  type: string;
  /** The role the field plays, under F13's `x-stainless-pagination-property` key. */
  'x-stainless-pagination-property': IInitPaginationPurpose;
  /** The item schema, on the items array only, holding the fields that sit on each item. */
  items?: IInitPaginationItems;
}
