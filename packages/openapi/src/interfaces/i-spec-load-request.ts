/**
 * What the spec loader is asked to load.
 */
export interface ISpecLoadRequest {
  /** The root spec files, in the order the user named them. */
  specPaths: readonly string[];
  /** Whether remote `http(s)` references may be fetched, over HTTPS only (D35). */
  allowRemoteRefs: boolean;
}
