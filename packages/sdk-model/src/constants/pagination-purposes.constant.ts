/**
 * The purposes an `x-stainless-pagination-property` can give a field (F13): the union of S1's list
 * and the client and runtime reference's, as F8 specifies.
 *
 * @remarks
 * From `wiki/03-stainless-reference/config-reference-client-and-runtime.md`, by page type: any,
 * offset, cursor, cursor_id, cursor_url and page_number.
 */
export const paginationPurposes: readonly string[] = [
  'items',
  'has_next_page',
  'max_per_page',
  'offset_count_param',
  'offset_total_count_field',
  'offset_count_start_field',
  'next_cursor_param',
  'next_cursor_field',
  'previous_cursor_param',
  'previous_cursor_field',
  'cursor_item_id',
  'next_cursor_id_param',
  'previous_cursor_id_param',
  'cursor_url_field',
  'page_number_param',
  'current_page_number_field',
  'total_page_count_field',
];
