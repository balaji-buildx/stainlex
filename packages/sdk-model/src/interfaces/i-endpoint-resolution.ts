import type { ISpecContext } from './i-spec-context.js';

/**
 * The state of reading one operation's parameters, request body and success response through
 * their `$ref`s (ruling S6, F1).
 */
export interface IEndpointResolution {
  /** The operation's pointer segments, `['paths', path, verb]`. */
  operationSegments: readonly string[];
  /** The spec a `$ref` is followed in, and the collector that receives each finding. */
  context: ISpecContext;
}
