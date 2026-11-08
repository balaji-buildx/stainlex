import type { IMethodStreamingModel } from '@stainlex/sdk-model';

import type { ITypeScope } from './i-type-scope.js';

/**
 * What `StreamingMethodService` needs to write a streaming method's return type, call and
 * overloads, from what `ResourceMethodService` has already written of the method.
 */
export interface IStreamingCallSource {
  /** How the method streams, which TypeScript writes (`findWrittenStreaming`). */
  streaming: IMethodStreamingModel;
  /** The method's name, camelCased. */
  methodName: string;
  /**
   * The written arguments: the positional ones, then the params argument when there is one, then
   * `options?: RequestOptions`.
   */
  signature: readonly string[];
  /** The params argument's name (`body`, `query` or `params`), or `null` when there is none. */
  paramsArgument: string | null;
  /** The non-streaming result type of a dual-mode method, `R` in `APIPromise<R>`. */
  responseType: string;
  /** The call of the client's HTTP helper, before any cast or unwrap. */
  call: string;
  /** A response scope, in which the event type is written. */
  responseScope: ITypeScope;
}
