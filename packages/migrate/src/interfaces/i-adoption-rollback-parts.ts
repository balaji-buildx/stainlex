import type { GitBranchService, GitRepositoryService, IReviewRequestHost } from '@stainlex/repo';

import type { AdoptionWorkspaceService } from '../services/adoption-workspace.service.js';

/**
 * The services `AdoptionRollbackService` undoes an adoption with.
 */
export interface IAdoptionRollbackParts {
  /** Deletes the scratch clone: the rollback before `--push`. */
  adoptionWorkspaceService: AdoptionWorkspaceService;
  /** Fetches, reverts N1 onto the integrated branch and pushes, fast-forward only. */
  gitRepositoryService: GitRepositoryService;
  /** Reads and moves local branches, compare-and-swapped, and commits G0's tree over G1. */
  gitBranchService: GitBranchService;
  /** Closes the adoption PR, or opens the revert PR, on the forge. */
  reviewRequestHost: IReviewRequestHost;
}
