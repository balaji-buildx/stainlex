/**
 * One purpose a pagination matcher looks for, and the wire names that can carry it.
 */
export interface IPaginationMatcherRow {
  /** The `x-stainless-pagination-property` purpose the field gets (F13), for example `next_cursor_param`. */
  purpose: string;
  /** The wire names that can carry the purpose, most preferred first. */
  names: readonly string[];
  /** The JSON types the field may have; a field of another type does not match. */
  schemaTypes: readonly string[];
  /** Whether the scheme cannot be proposed without this purpose. */
  isRequired: boolean;
  /** Whether the field is read on the page's item rather than on the response (`cursor_item_id`). */
  isItemField: boolean;
}
