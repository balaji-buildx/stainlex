import type { PaginationKind } from '@stainlex/sdk-model';

import type { IPaginationMatcherRow } from './i-pagination-matcher-row.js';

/**
 * The request parameters and response fields that make a list method fit one page type.
 */
export interface IPaginationMatcher {
  /** The page type a match proposes. */
  kind: PaginationKind;
  /** The query parameters to look for, in the order they are written into the scheme. */
  requestRows: readonly IPaginationMatcherRow[];
  /** The response fields to look for beyond the common ones, in the order they are written. */
  responseRows: readonly IPaginationMatcherRow[];
}
