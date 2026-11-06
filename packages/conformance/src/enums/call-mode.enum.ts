/**
 * How the driver makes one scenario call and what it reports back (M2a modes; `consumeStream` is M2b).
 */
export enum CallMode {
  /** Awaits the call and reports the parsed data. */
  await = 'await',
  /** Iterates every item of a paginated list and reports the item array. */
  iterateAll = 'iterateAll',
  /** Walks the pages with `hasNextPage()` and `getNextPage()` and reports one item array per page. */
  pages = 'pages',
  /** Aborts the call after `abortAfterMs` milliseconds. */
  abortAfterMs = 'abortAfterMs',
  /** Starts `concurrency` copies of the call at once and reports each run. */
  concurrent = 'concurrent',
  /** Awaits `withResponse()` and reports `data` and the response. */
  withResponse = 'withResponse',
}
