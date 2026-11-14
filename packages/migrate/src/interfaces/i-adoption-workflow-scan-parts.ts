import type { GitRepositoryService } from '@stainlex/repo';

/**
 * The services `AdoptionWorkflowScanService` reads the scratch clone through.
 */
export interface IAdoptionWorkflowScanParts {
  /** Resolves G0 and N0 and lists the lines N0 adds over G0, in the scratch clone only. */
  gitRepositoryService: GitRepositoryService;
}
