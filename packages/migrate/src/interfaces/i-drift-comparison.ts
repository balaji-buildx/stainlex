/**
 * The two sides `adopt`'s drift classification reads, written inside the scratch clone's
 * `.git/stainlex/` so T1 in its working tree is never touched.
 */
export interface IDriftComparison {
  /** G0, the tip of `generated`, by full hash. */
  generatedCommit: string;
  /** G0's tree, with G0's manifest version in its release-managed paths. */
  baselineDirectory: string;
  /** A copy of T1, with G0's manifest version written back into its release-managed paths. */
  regeneratedDirectory: string;
}
