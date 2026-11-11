/**
 * What one target's baseline compile check looked at (`--breaking`).
 */
export interface IDiffBaseline {
  /** The target checked. */
  target: string;
  /** The commit of the SDK repository whose tests were checked, or `null` for the base build's own tests. */
  baselineRevision: string | null;
  /** The baseline test files laid over the head build, sorted. */
  checkedFiles: readonly string[];
}
