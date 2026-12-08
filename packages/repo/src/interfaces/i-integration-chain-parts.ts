import type { ConflictReviewService } from '../services/conflict-review.service.js';
import type { CustomCodeInvariantService } from '../services/custom-code-invariant.service.js';
import type { GeneratedBranchService } from '../services/generated-branch.service.js';
import type { GitBranchService } from '../services/git-branch.service.js';
import type { GitRepositoryService } from '../services/git-repository.service.js';
import type { MergeChainService } from '../services/merge-chain.service.js';

/**
 * The collaborators of `IntegrationChainService` and `ConfigBranchService`, grouped so the
 * constructor stays within the parameter cap.
 */
export interface IIntegrationChainParts {
  /** Reads revisions and pushes, fast-forward only. */
  readonly git: GitRepositoryService;
  /** Reads branch tips. */
  readonly branches: GitBranchService;
  /** Creates the local integrated branch from `origin`'s copy, and tells whether it is checked out. */
  readonly generatedBranchService: GeneratedBranchService;
  /** Lists the queue and cherry-picks each generated commit (task 558). */
  readonly mergeChain: MergeChainService;
  /** Checks that the custom code survived (task 559). */
  readonly invariant: CustomCodeInvariantService;
  /** Opens, reads, resumes from and closes the conflict review. */
  readonly conflictReview: ConflictReviewService;
}
