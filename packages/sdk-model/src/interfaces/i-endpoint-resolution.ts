import type { IOpenApiComponents } from '@stainlex/openapi';

/**
 * The state of reading one operation's parameters, request body and success response through
 * their `$ref`s (ruling S6).
 */
export interface IEndpointResolution {
  /** The operation's pointer segments, `['paths', path, verb]`. */
  operationSegments: readonly string[];
  /** The spec's components, which a `$ref` names. */
  components: IOpenApiComponents;
  /** Receives the pointer of each node whose `$ref` cannot be followed, in the order met. */
  unresolvedReferences: string[];
}
