import type { IRequestEntries } from './i-request-entries.js';

/** What `ResourceMethodService` has written of a method that does not stream, to write its call. */
export interface IPlainCallSource {
  /** The written path. */
  path: string;
  /** The path and options the client's HTTP helper is called with, as one argument list. */
  request: string;
  /** The request options the params add, from `RequestEntryService.renderRequestEntries`. */
  entries: IRequestEntries;
}
