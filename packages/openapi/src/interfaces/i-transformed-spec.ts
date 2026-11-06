import type { IBundledSpec } from './i-bundled-spec.js';
import type { IConfigOrigin } from './i-config-origin.js';

/**
 * A bundled spec after `openapi.transforms` ran: its `data` and `origins` are the transformed
 * ones, and every node a transform wrote names its config entry.
 */
export interface ITransformedSpec extends IBundledSpec {
  /** Which transform entry wrote each subtree; empty when no transform wrote anything. */
  readonly configOrigins: readonly IConfigOrigin[];
}
