/**
 * The options `stainlex adopt` reads from its own flags, as commander hands them over.
 */
export interface IAdoptCommandOptions {
  /** `--frozen-at`: when Stainless was frozen, as an ISO 8601 time; absent when not given. */
  frozenAt?: string;
}
