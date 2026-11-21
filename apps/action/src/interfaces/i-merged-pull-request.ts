/**
 * The merged pull request a `merge` run integrates (M6 task 590), which push mode found from the
 * pushed commit (task 589).
 */
export interface IMergedPullRequest {
  /** The pull request's number, as the forge's comment routes take it. */
  id: string;
  /** The commit the merge made on the base branch. */
  mergeCommit: string;
}
