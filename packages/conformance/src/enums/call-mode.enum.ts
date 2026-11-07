/**
 * How the driver makes one scenario call and what it reports back (M2a modes, then M2b's
 * `consumeStream`, `downloadToFile` and `webSocketSession`).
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
  /**
   * Awaits the call, then reads it with `for await` and reports the item array; with `breakAfter`, leaves
   * the loop after that many items (M2b task 63).
   */
  consumeStream = 'consumeStream',
  /**
   * Awaits the call, a `Response`, pipes its body to `runs/<key>/download.bin`, stopping after
   * `readBytes` when set, and reports `{ bytesWritten, sha256 }` of the file (M2b task 64).
   */
  downloadToFile = 'downloadToFile',
  /**
   * Opens the target's WebSocket class with the client and the request options, runs the `session`
   * steps in order, and reports `{ received, closeCode, reconnects }` (M2b task 65).
   */
  webSocketSession = 'webSocketSession',
}
