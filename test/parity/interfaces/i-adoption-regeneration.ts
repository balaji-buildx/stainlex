import type { ICustomCodeDiff } from './i-custom-code-diff.js';
import type { IReviewResolution } from './i-review-resolution.js';

/**
 * One of the 10 regenerations after an adoption (task 641), as the regeneration spec's setup records
 * it. A conflicted regeneration is measured after its review merged and the next build of the same
 * inputs landed it on `next`.
 */
export interface IAdoptionRegeneration {
  /** Its number, 1 to 10: how many synthetic spec patches its inputs carry. */
  index: number;
  /** Every diagnostic code the patched build raised, in output order. */
  codes: string[];
  /** The codes of the Errors and Fatals the patched build raised, in output order. */
  errorCodes: string[];
  /** The messages of the `Repo/MergeVetEnvironment` notes of the patched build and the landing build: the unresolved modules. */
  environmentNotes: string[];
  /** The failures of the patched build and, when there was one, the landing build. */
  errorMessages: string[];
  /** The paths the patched build's generated commit changed; empty when it committed nothing. */
  changedPaths: string[];
  /** Whether the patched build opened a conflict review (`Repo/ConflictPrOpened`). */
  isConflicted: boolean;
  /** Whether the mirror then held the review's branch pair. */
  isReviewOpened: boolean;
  /** Whether the scripted GitHub API then held an open pull request for the review. */
  hasForgePullRequest: boolean;
  /** Whether `next` stayed where it was while the review was open (`true` when there was none). */
  isNextHeldForReview: boolean;
  /** How the human resolved the review, or `null` when there was none. */
  resolution: IReviewResolution | null;
  /** Whether the landing build that integrated the review opened another; `false` when none ran. */
  isLandingConflicted: boolean;
  /** Whether every move of `generated` and `next` on the mirror was a fast-forward. */
  isFastForward: boolean;
  /** Whether `next` moved once the regeneration was integrated. */
  isNextAdvanced: boolean;
  /** The newest `Stainlex-Generated-Commit` trailer on `next`'s first-parent history once integrated. */
  nextTrailer: string;
  /** `generated`'s tip once integrated. */
  generatedTip: string;
  /** C0's added lines missing from `generated..next` once integrated. */
  lostLines: number;
  /** Lines `generated..next` adds beyond C0 once integrated. */
  addedLines: number;
  /** `generated..next` outside release-managed paths and `extra-files`, once integrated. */
  customCode: ICustomCodeDiff[];
  /**
   * What repo adoption §4 says it must be: C0 there, with each file a human resolved replaced by the
   * custom code that human kept.
   */
  expectedCustomCode: ICustomCodeDiff[];
}
