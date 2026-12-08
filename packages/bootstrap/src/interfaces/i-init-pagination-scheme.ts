import type { IPaginationSchemeConfig } from '@stainlex/config';

import type { IInitPaginationFragment } from './i-init-pagination-fragment.js';

/**
 * One entry of the `pagination` list `init` writes: the keys of `IPaginationSchemeConfig` it uses,
 * with `request` and `response` as ordered maps.
 */
export interface IInitPaginationScheme extends Pick<IPaginationSchemeConfig, 'name' | 'type'> {
  /** The query parameters involved, by wire name, in matcher order. */
  request: ReadonlyMap<string, IInitPaginationFragment>;
  /** The response fields involved, by wire name, in matcher order. */
  response: ReadonlyMap<string, IInitPaginationFragment>;
}
