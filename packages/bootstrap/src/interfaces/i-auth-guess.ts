import type { IClientOptionConfig, IResolvedEditions } from '@stainlex/config';

/**
 * The auth, environments and editions `init` proposes (F9).
 */
export interface IAuthGuess {
  /**
   * The `client_settings.opts` entries, by option name. Listed in the ordinal order of the security
   * scheme names they come from, so the order is the same on every run.
   */
  clientOptions: Record<string, IClientOptionConfig>;
  /** The `environments` map, name to URL, in the spec's `servers` order. The first is the default. */
  environments: Record<string, string>;
  /** The newest top-level edition and the newest edition of each enabled target. */
  editions: IResolvedEditions;
}
