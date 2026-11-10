import type { IStainlessConfig, ITargetsConfig } from '@stainlex/config';

import type { IInitClientSettings } from './i-init-client-settings.js';
import type { IInitPaginationScheme } from './i-init-pagination-scheme.js';
import type { IInitResource } from './i-init-resource.js';

/**
 * The config `init` proposes, before it is printed: the `IStainlessConfig` keys it uses, with every
 * name-keyed map as a `ReadonlyMap` in the order it prints.
 *
 * @remarks
 * A plain object cannot hold that order: ECMAScript lists an integer-like key (`2`, `10`) first, in
 * numeric order, whatever order it was added in. Maps keep the documented order (`$shared`, `$client`,
 * then walk order), so a resource named `2` prints where the walk met it (P3). The keys themselves are
 * the config schema's, picked from `IStainlessConfig`.
 */
export interface IInitConfig extends Pick<
  IStainlessConfig,
  'organization' | 'edition' | 'unspecified_endpoints'
> {
  /** The named base URLs, the first being the default (F10). */
  environments?: ReadonlyMap<string, string>;
  /** The client options (F10, F11). */
  client_settings?: IInitClientSettings;
  /** The shipped targets, each with its newest verified edition; keys are the schema's target names. */
  targets: ITargetsConfig;
  /** The proposed page schemes, in the list form (F13). */
  pagination?: readonly IInitPaginationScheme[];
  /** The resources, by name. */
  resources: ReadonlyMap<string, IInitResource>;
}
