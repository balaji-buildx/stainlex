import type { IMigrateModule } from '@stainlex/migrate';
import type { GitRepositoryService } from '@stainlex/repo';
import type { YamlSourceService } from '@stainlex/source-positions';

import type { BuildService } from '../services/build.service.js';
import type { EnvService } from '../services/env.service.js';
import type { IPipelineParts } from './i-pipeline-parts.js';
import type { IWriterCheckWiring } from './i-writer-check-wiring.js';

/**
 * What the migrate wiring hands the wiring of `adopt`, `adopt --resume` and `adopt --rollback`.
 */
export interface IAdoptionWiring {
  /** The shared diagnostics and openapi modules, the runner, the clock and the version. */
  pipelineParts: IPipelineParts;
  /** Builds T1 and measures the candidate. */
  buildService: BuildService;
  /** The adoption steps. */
  migrateModule: IMigrateModule;
  /** Git over the one child-process service. */
  gitRepositoryService: GitRepositoryService;
  /** Reads the forge's token and API URL. */
  envService: EnvService;
  /** Parses the exported transformed spec. */
  yamlSourceService: YamlSourceService;
  /** The writers and the check runner, for T1's writer check (task 633). */
  writerCheckWiring: IWriterCheckWiring;
}
