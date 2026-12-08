import type { IPythonAnnotation } from './i-python-annotation.js';

/**
 * What a paginated method is written with besides its arguments: the page class it parses each
 * response into and the item model each page holds.
 */
export interface IResourcePageParts {
  /** The page class with its item, as `page=` passes it: `SyncCursorPage[Card]`, or the async class. */
  page: IPythonAnnotation;
  /** The item model, as `model=` passes it: `Card`. */
  item: IPythonAnnotation;
  /** What the method returns: the page, or `AsyncPaginator[Card, AsyncCursorPage[Card]]` when async. */
  returnType: IPythonAnnotation;
}
