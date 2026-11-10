import type { IInitPaginationFragment } from './i-init-pagination-fragment.js';

/**
 * The `items` block of the items array's fragment: where F13 reads the fields of each item, such as
 * `cursor_item_id`.
 */
export interface IInitPaginationItems {
  /** Always `object`. */
  type: 'object';
  /** The item fields, in matcher order. */
  properties: ReadonlyMap<string, IInitPaginationFragment>;
}
