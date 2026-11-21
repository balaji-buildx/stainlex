/**
 * The release branch a config names for `stainlex preview` (F38, F40).
 */
export interface IConfiguredReleaseBranch {
  /** The branch, as the config spells it. */
  branch: string;
  /** The key path it was read from, such as `targets.typescript.publish.release.branch`. */
  source: string;
}
