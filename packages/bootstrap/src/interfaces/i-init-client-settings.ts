import type { IClientOptionConfig } from '@stainlex/config';

/**
 * The `client_settings` block `init` writes.
 */
export interface IInitClientSettings {
  /** The options by name. */
  opts: ReadonlyMap<string, IClientOptionConfig>;
}
