import type { IImportItem } from './i-import-item.js';

/**
 * What a Runscope mapper returns: the converted value and the findings about it.
 *
 * @typeParam T - the stainlex structure produced.
 */
export interface IMappedValue<T> {
  /** The converted value; `null` when an item is `manual` and nothing is written. */
  value: T | null;
  /** One item per source value the mapper read. */
  items: IImportItem[];
}
