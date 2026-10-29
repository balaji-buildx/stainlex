import type { IConfigDocument, IStainlessConfig } from '@stainlex/config';

import type { IConfigKeyOrder } from './i-config-key-order.js';
import type { IEndpoint } from './i-endpoint.js';
import type { ISchemaContext } from './i-schema-context.js';

/**
 * The resolved inputs one SDK-model build shares between its steps.
 */
export interface ISdkModelBuildContext extends ISchemaContext {
  /** The loaded config document, for the positions of config findings. */
  configDocument: IConfigDocument;
  /** The validated config, for typed values looked up by name. */
  config: IStainlessConfig;
  /** The config's key order, which every collection of the SDK model follows. */
  keyOrder: IConfigKeyOrder;
  /**
   * Every spec endpoint, keyed by its `"<verb> <path>"` shorthand.
   *
   * @remarks
   * A lookup only, never iterated (P3).
   */
  endpointsByKey: ReadonlyMap<string, IEndpoint>;
}
