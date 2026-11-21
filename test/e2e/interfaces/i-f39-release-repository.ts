/** The scratch git repository a release is published from, and the bare remote that receives its tag (task 584). */
export interface IF39ReleaseRepository {
  /** The working clone, holding `CHANGELOG.md` at the release commit. */
  clonePath: string;
  /** The bare remote the tag is pushed to. */
  remotePath: string;
  /** The full hash of the release commit. */
  commit: string;
  /** `CHANGELOG.md` as committed. */
  changelog: string;
}
