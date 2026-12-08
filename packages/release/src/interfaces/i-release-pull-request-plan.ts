import type { IReviewRequest, IReviewRequestDraft } from '@stainlex/repo';
import type { IOutputFile } from '@stainlex/writer-kit';

/**
 * A release PR decided but not yet published: the version, the files its head branch carries at
 * that version, and the request to open or update once the branch is pushed (F38).
 */
export interface IReleasePullRequestPlan {
  /** The version the PR releases: the computed one, or a valid version a person put in its title. */
  readonly version: string;
  /** The open release PR, or `null` when none is open yet. */
  readonly openRequest: IReviewRequest | null;
  /** The head branch, the release branch, the title and the body. */
  readonly draft: IReviewRequestDraft;
  /** `CHANGELOG.md`, the manifest and each extra file, at `version`, for the head branch. */
  readonly files: readonly IOutputFile[];
  /** `codeflow.reviewers`; those the PR does not already ask are requested on publish. */
  readonly reviewers: readonly string[];
}
