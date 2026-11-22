import type { FailOnPolicyService } from '@stainlex/diagnostics';
import type { GitBranchService, GitRepositoryService, IReviewRequestHost } from '@stainlex/repo';

/**
 * The services `AdoptionPushService` publishes an adoption with.
 */
export interface IAdoptionPushParts {
  /** Reads the adopted repository's `origin` URL and pushes, fast-forward only and atomically. */
  gitRepositoryService: GitRepositoryService;
  /** Reads and creates the local review branch, compare-and-swapped. */
  gitBranchService: GitBranchService;
  /** Finds or opens the adoption PR on the forge (a part of `IGitHost`). */
  reviewRequestHost: IReviewRequestHost;
  /** Judges the run's diagnostics at the Error threshold, as `adopt`'s exit code does. */
  failOnPolicyService: FailOnPolicyService;
}
