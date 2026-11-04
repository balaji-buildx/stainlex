import { PaginationKind } from '../enums/pagination-kind.enum.js';

/** The purposes every page kind accepts (F13): the items, `has_next_page` and `max_per_page`. */
export const commonPaginationPurposes: readonly string[] = [
  'items',
  'has_next_page',
  'max_per_page',
];

/**
 * The purposes each page kind accepts beyond the common ones (F13), the one list of purposes
 * stainlex declares.
 *
 * @remarks
 * From `wiki/03-stainless-reference/config-reference-client-and-runtime.md`, by page type: offset,
 * cursor, cursor_id, cursor_url and page_number, the union of S1's list and the client and runtime
 * reference's, as F8 specifies. `fake_page` accepts only the common ones (UNCONFIRMED, D18).
 */
export const kindPaginationPurposes: ReadonlyMap<PaginationKind, readonly string[]> = new Map([
  [
    PaginationKind.offset,
    ['offset_count_param', 'offset_total_count_field', 'offset_count_start_field'],
  ],
  [
    PaginationKind.cursor,
    ['next_cursor_param', 'next_cursor_field', 'previous_cursor_param', 'previous_cursor_field'],
  ],
  [PaginationKind.cursorId, ['cursor_item_id', 'next_cursor_id_param', 'previous_cursor_id_param']],
  [PaginationKind.cursorUrl, ['cursor_url_field']],
  [
    PaginationKind.pageNumber,
    ['page_number_param', 'current_page_number_field', 'total_page_count_field'],
  ],
  [PaginationKind.fakePage, []],
]);

/**
 * Every purpose an `x-stainless-pagination-property` can give a field (F13): the common ones, then
 * each kind's, derived from the two declarations above.
 */
export const paginationPurposes: readonly string[] = [
  ...commonPaginationPurposes,
  ...[...kindPaginationPurposes.values()].flat(),
];

/**
 * The purposes each page kind cannot page without, the items aside: what fetches the next page,
 * each one of that kind's purposes above. stainlex does not infer an untagged field's purpose
 * (UNCONFIRMED, D38: Stainless's inference is not documented), so a scheme without one of these
 * is refused.
 */
export const requiredKindPaginationPurposes: ReadonlyMap<PaginationKind, readonly string[]> =
  new Map([
    [PaginationKind.offset, ['offset_count_param']],
    [PaginationKind.cursor, ['next_cursor_param', 'next_cursor_field']],
    [PaginationKind.cursorId, ['next_cursor_id_param', 'cursor_item_id']],
    [PaginationKind.cursorUrl, ['cursor_url_field']],
    [PaginationKind.pageNumber, ['page_number_param']],
    [PaginationKind.fakePage, []],
  ]);

/**
 * The purposes that stop a counted page kind past its last page, for `continue_on_empty_items`
 * (F13): `has_next_page`, or the total the response states. An offset or page-number scheme that
 * steps past an empty page with neither never stops, so its `continue_on_empty_items` is refused
 * with `Config/NotYetHonoured` rather than written as an SDK that never stops paging. The other
 * kinds stop on a missing cursor or URL.
 */
export const emptyPageStopPurposes: ReadonlyMap<PaginationKind, readonly string[]> = new Map([
  [PaginationKind.offset, ['has_next_page', 'offset_total_count_field']],
  [PaginationKind.pageNumber, ['has_next_page', 'total_page_count_field']],
]);
