import type { GitRepositoryService } from '@stainlex/repo';

/**
 * The services `AdoptionDatePairingService` reads the repository and the config repository through.
 */
export interface IAdoptionDatePairingParts {
  /** Reads files, dates commits and names blobs from git's object store, read only. */
  gitRepositoryService: GitRepositoryService;
}
