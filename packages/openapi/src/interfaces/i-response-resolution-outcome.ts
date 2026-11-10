/**
 * What resolving a `$ref` as a response did: whether it was followed, and every code recorded.
 */
export interface IResponseResolutionOutcome {
  /** Whether the reference resolved to a response. */
  resolved: boolean;
  /** The code of each finding the resolution recorded, in order. */
  codes: string[];
}
