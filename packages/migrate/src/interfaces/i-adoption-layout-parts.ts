import type { GitRepositoryService } from '@stainlex/repo';

/**
 * The services `AdoptionLayoutService` reads a repository through.
 */
export interface IAdoptionLayoutParts {
  /** Lists branches and reads trees and files from a repository's object store. */
  gitRepositoryService: GitRepositoryService;
}
