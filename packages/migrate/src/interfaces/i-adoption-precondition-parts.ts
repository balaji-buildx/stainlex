import type { GitRepositoryService } from '@stainlex/repo';

/**
 * The services `AdoptionPreconditionService` reads a repository through.
 */
export interface IAdoptionPreconditionParts {
  /** Reads authors, cherry lists, merge bases and the working tree; writes nothing. */
  gitRepositoryService: GitRepositoryService;
}
