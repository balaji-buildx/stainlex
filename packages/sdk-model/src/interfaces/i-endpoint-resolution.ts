import type { IEndpointShapeContext } from './i-endpoint-shape-context.js';

/**
 * The state of reading one operation's parameters, request body and success response through
 * their `$ref`s (ruling S6, F1).
 */
export interface IEndpointResolution {
  /** The operation's pointer segments, `['paths', path, verb]`. */
  operationSegments: readonly string[];
  /**
   * The spec a `$ref` is followed in, the collector that receives each finding, and the targets a
   * body's media type must serve.
   */
  context: IEndpointShapeContext;
}
