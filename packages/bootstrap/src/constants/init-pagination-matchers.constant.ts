import { PaginationKind } from '@stainlex/sdk-model';

import type { IPaginationMatcher } from '../interfaces/i-pagination-matcher.js';
import type { IPaginationMatcherRow } from '../interfaces/i-pagination-matcher-row.js';

/**
 * The row that finds the items array every page type reads.
 *
 * @remarks
 * stainlex's own table, not Stainless behaviour: Stainless published no matcher for `init`, so these
 * wire names are common API conventions chosen here (F9 note, 2026-11-11). The purposes are F13's.
 */
export const initItemsRow: IPaginationMatcherRow = {
  purpose: 'items',
  names: ['data', 'items', 'results', 'records'],
  schemaTypes: ['array'],
  isRequired: true,
  isItemField: false,
};

/**
 * The response fields every page type reads, written first into every proposed scheme: the items
 * array, then `has_next_page`. `max_per_page` is never proposed, since F13 records its runtime effect
 * as UNCONFIRMED. Same provenance as `initItemsRow`: stainlex's own.
 */
export const initCommonPaginationRows: readonly IPaginationMatcherRow[] = [
  initItemsRow,
  {
    purpose: 'has_next_page',
    names: ['has_more', 'has_next_page', 'has_next'],
    schemaTypes: ['boolean'],
    isRequired: false,
    isItemField: false,
  },
];

/**
 * The pagination matcher table `init` uses: for each page type, the query parameters and response
 * fields that make a `list` method fit it. A type is proposed only when every required row is found.
 *
 * @remarks
 * stainlex's own table, not Stainless behaviour (F9 note, 2026-11-11): the wire names are common API
 * conventions, and the purposes and the `request` and `response` split are F13's. The rows a type
 * cannot page without are the ones F13 requires of a scheme of that type. A type is tried in the order
 * listed, and the first that fits wins, so `cursor_id` (the type raw 02 recommends) is tried first and
 * `cursor_url`, which needs no request parameter, last. `fake_page` is never proposed: its behaviour
 * is UNCONFIRMED (F13, D18).
 */
export const initPaginationMatchers: readonly IPaginationMatcher[] = [
  {
    kind: PaginationKind.cursorId,
    requestRows: [
      {
        purpose: 'next_cursor_id_param',
        names: ['starting_after', 'after'],
        schemaTypes: ['string', 'integer'],
        isRequired: true,
        isItemField: false,
      },
      {
        purpose: 'previous_cursor_id_param',
        names: ['ending_before', 'before'],
        schemaTypes: ['string', 'integer'],
        isRequired: false,
        isItemField: false,
      },
    ],
    responseRows: [
      {
        purpose: 'cursor_item_id',
        names: ['id'],
        schemaTypes: ['string', 'integer'],
        isRequired: true,
        isItemField: true,
      },
    ],
  },
  {
    kind: PaginationKind.cursor,
    requestRows: [
      {
        purpose: 'next_cursor_param',
        names: ['cursor', 'page_token', 'next_cursor', 'next_page_token'],
        schemaTypes: ['string'],
        isRequired: true,
        isItemField: false,
      },
    ],
    responseRows: [
      {
        purpose: 'next_cursor_field',
        names: ['next_cursor', 'next_page_token', 'next_page_cursor', 'cursor'],
        schemaTypes: ['string'],
        isRequired: true,
        isItemField: false,
      },
    ],
  },
  {
    kind: PaginationKind.offset,
    requestRows: [
      {
        purpose: 'offset_count_param',
        names: ['offset', 'skip'],
        schemaTypes: ['integer'],
        isRequired: true,
        isItemField: false,
      },
    ],
    responseRows: [
      {
        purpose: 'offset_total_count_field',
        names: ['total', 'total_count'],
        schemaTypes: ['integer'],
        isRequired: false,
        isItemField: false,
      },
    ],
  },
  {
    kind: PaginationKind.pageNumber,
    requestRows: [
      {
        purpose: 'page_number_param',
        names: ['page', 'page_number'],
        schemaTypes: ['integer'],
        isRequired: true,
        isItemField: false,
      },
    ],
    responseRows: [
      {
        purpose: 'current_page_number_field',
        names: ['page', 'current_page', 'page_number'],
        schemaTypes: ['integer'],
        isRequired: false,
        isItemField: false,
      },
      {
        purpose: 'total_page_count_field',
        names: ['total_pages', 'page_count', 'pages'],
        schemaTypes: ['integer'],
        isRequired: false,
        isItemField: false,
      },
    ],
  },
  {
    kind: PaginationKind.cursorUrl,
    requestRows: [],
    responseRows: [
      {
        purpose: 'cursor_url_field',
        names: ['next', 'next_url', 'next_page_url'],
        schemaTypes: ['string'],
        isRequired: true,
        isItemField: false,
      },
    ],
  },
];
