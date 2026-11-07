import type { ITypeScope } from './i-type-scope.js';

/** What `ResourceMethodService` has written of a method that does not stream, to write its call. */
export interface IPlainCallSource {
  /** The written path. */
  path: string;
  /** The path and options the client's HTTP helper is called with, as one argument list. */
  request: string;
  /** The entries of the options the HTTP helper is called with, from `listOptionEntries`. */
  optionEntries: readonly string[];
  /** A response scope, in which the response type is written. */
  responseScope: ITypeScope;
}
