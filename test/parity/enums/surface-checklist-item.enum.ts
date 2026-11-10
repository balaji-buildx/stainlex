/**
 * The six rows of F21 acceptance 3's structural checklist (`wiki/02-spec/f21-typescript.md`), read
 * against Anthropic 0.85.0 (D61).
 */
export enum SurfaceChecklistItem {
  /** The same `src/` layout. */
  layout = 'layout',
  /** A default-exported client class taking one options object with `apiKey`. */
  client = 'client',
  /** The same error class names. */
  errorClasses = 'errorClasses',
  /** `for await` auto-paging plus `hasNextPage()` and `getNextPage()`. */
  paging = 'paging',
  /** `.asResponse()` and `.withResponse()` on what a method returns. */
  rawResponse = 'rawResponse',
  /** A per-call options argument last on every method. */
  requestOptions = 'requestOptions',
}
