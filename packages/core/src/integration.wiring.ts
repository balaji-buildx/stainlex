import {
  GeneratedBranchService,
  GeneratedCommitService,
  GitRepositoryService,
  ProductionCloneService,
} from '@stainlex/repo';

import { gitExecutable } from './constants/git-executable.constant.js';
import type { IIntegrationWiring } from './interfaces/i-integration-wiring.js';
import { IntegrationService } from './services/integration.service.js';

/**
 * Wires `build --integrate`: git over the one child-process service, the clone check, the generated
 * commit, and the target build that fills the scratch directory.
 *
 * @param wiring - the runner, the target build, the shipped targets and the version.
 * @returns the integration service.
 */
export function createIntegrationService(wiring: IIntegrationWiring): IntegrationService {
  const gitRepositoryService = new GitRepositoryService(wiring.runner, gitExecutable);
  const generatedBranchService = new GeneratedBranchService(wiring.runner, gitExecutable);
  return new IntegrationService({
    targetBuildService: wiring.targetBuildService,
    productionCloneService: new ProductionCloneService(
      gitRepositoryService,
      generatedBranchService,
    ),
    generatedCommitService: new GeneratedCommitService(
      gitRepositoryService,
      generatedBranchService,
    ),
    gitRepositoryService,
    shippedTargets: wiring.shippedTargets,
    generatorVersion: wiring.generatorVersion,
  });
}
