import type { IRequestEntries } from './i-request-entries.js';

/** A method's written arguments and how its params reach the request, from `ResourceMethodService`. */
export interface IMethodArguments {
  /** The params argument's name (`body`, `query` or `params`), or `null` when there is none. */
  paramsArgument: string | null;
  /** The statements before the call, such as destructuring a `params` argument. */
  statements: string[];
  /** The request options the params add. */
  entries: IRequestEntries;
  /** The arguments: positional, then params, then `options?: RequestOptions`. */
  signature: string[];
}
