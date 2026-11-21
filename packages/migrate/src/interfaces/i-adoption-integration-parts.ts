import type {
  ConflictResolutionService,
  ConflictReviewService,
  GitBranchService,
  GitRepositoryService,
  MergeChainService,
} from '@stainlex/repo';

/**
 * The services `AdoptionIntegrationService` commits G1 and carries D onto the integrated branch
 * with, all in the scratch clone.
 */
export interface IAdoptionIntegrationParts {
  /** Resolves G0 and N0 and commits T1 as G1. */
  gitRepositoryService: GitRepositoryService;
  /** Reads local branch tips and moves `generated` and the integrated branch, compare-and-swapped. */
  gitBranchService: GitBranchService;
  /** Cherry-picks G1 onto the integrated branch (M6's merge chain, F37). */
  mergeChainService: MergeChainService;
  /** Settles a conflicted pick's files by AST merge before any review is opened (M6, tasks 560–563). */
  conflictResolutionService: ConflictResolutionService;
  /** Creates the conflict branches and opens the one review request through the forge's host. */
  conflictReviewService: ConflictReviewService;
}
