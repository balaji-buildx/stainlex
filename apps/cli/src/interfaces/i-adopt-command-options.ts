/**
 * The options `stainlex adopt` reads from its own flags, as commander hands them over.
 */
export interface IAdoptCommandOptions {
  /** `--frozen-at`: when Stainless was frozen, as an ISO 8601 time; absent when not given. */
  frozenAt?: string;
  /** `--config-repo`: the config repository for the ladder's rung 4; absent when not given. */
  configRepo?: string;
  /** `--transformed-spec`: the exported transformed spec for the ladder's rung 5; absent when not given. */
  transformedSpec?: string;
}
