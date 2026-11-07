/** The edition switches the client model reads, resolved for one config (F3). */
export interface IClientEditionSwitches {
  /** Whether edition `2026-01-30`'s per-endpoint security is on (F11 target contract 5). */
  isPerEndpointSecurity: boolean;
  /**
   * Whether edition `typescript.2025-10-10` makes pnpm the default package manager; `yarn` is the
   * default when it is off (F21, F34).
   */
  isPnpmDefault: boolean;
}
