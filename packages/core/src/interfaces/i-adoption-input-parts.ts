import type { IOpenapiModule } from '@stainlex/openapi';
import type { GitRepositoryService } from '@stainlex/repo';
import type { YamlSourceService } from '@stainlex/source-positions';

import type { BuildService } from '../services/build.service.js';

/**
 * The collaborators of `AdoptionInputService`.
 */
export interface IAdoptionInputParts {
  /** Loads the candidate and builds its SDK model, writing nothing. */
  buildService: BuildService;
  /** The raw-byte hashes of the config and the spec. */
  openapiModule: IOpenapiModule;
  /** Parses the exported transformed spec. */
  yamlSourceService: YamlSourceService;
  /**
   * Computes git blob ids, so rung 4 can compare the candidate with a config-repo commit, and
   * writes that commit's tree from the scratch clone when it is the candidate.
   */
  gitRepositoryService: GitRepositoryService;
}
