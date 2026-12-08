import type { GitRepositoryService } from '@stainlex/repo';

import type { AdoptionReleasePathService } from '../services/adoption-release-path.service.js';

/**
 * The services `AdoptionWorkspaceService` makes and fills the scratch clone with.
 */
export interface IAdoptionWorkspaceParts {
  /** Clones, fetches and detaches in the scratch clone. */
  gitRepositoryService: GitRepositoryService;
  /** Writes the manifest version into T1's release-managed paths. */
  adoptionReleasePathService: AdoptionReleasePathService;
}
