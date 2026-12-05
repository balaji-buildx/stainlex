/**
 * One of the 10 regenerations after an adoption (task 641), as the regeneration spec records it.
 */
export interface IAdoptionRegeneration {
  /** Its number, 1 to 10: how many synthetic spec patches its inputs carry. */
  index: number;
  /** Every diagnostic code `build --integrate` raised, in output order. */
  codes: string[];
  /** Whether it opened a conflict review (`Repo/ConflictPrOpened`). */
  isConflicted: boolean;
  /** Whether the mirror held the review's branch pair, `generated--merge-conflict` into `integrated--merge-conflict`, after it. */
  isReviewOpened: boolean;
  /** Whether the scripted GitHub API held an open pull request for that review. */
  hasForgePullRequest: boolean;
  /** The paths the human resolved in that review, or empty. */
  resolvedPaths: string[];
  /** C0's added lines missing from `generated..next` once it is integrated. */
  lostLines: number;
  /** Lines `generated..next` adds beyond C0 once it is integrated. */
  addedLines: number;
}
