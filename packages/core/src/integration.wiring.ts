import {
  ConflictResolutionService,
  ConflictReviewService,
  CustomCodeInvariantService,
  GeneratedBranchService,
  GeneratedCommitService,
  GitBranchService,
  GitRepositoryService,
  IntegrationChainService,
  type IReviewRequestHost,
  LocalGitHost,
  MergeChainService,
  mergeGrammarSources,
  ProductionCloneService,
} from '@stainlex/repo';

import { gitExecutable } from './constants/git-executable.constant.js';
import type { IIntegrationWiring } from './interfaces/i-integration-wiring.js';
import { EnvService } from './services/env.service.js';
import { IntegrationService } from './services/integration.service.js';
import { ToolchainService } from './services/toolchain.service.js';

/**
 * Wires `build --integrate`: git over the one child-process service, the clone check, the generated
 * commit, the merge chain onto the integrated branch (cherry-pick, the AST merge, the custom-code
 * invariant, the conflict review), and the target build that fills the scratch directory.
 *
 * @param wiring - the runner, the target build, the shipped targets and the version.
 * @returns the integration service.
 * @remarks
 * The review host is the forge a build request carries (the action's `build` mode, task 586-F),
 * else `LocalGitHost`, which is the CLI's. The local host's printed lines are dropped, because core
 * writes nothing to stdout (`--format json` must stay parseable): the branches and the local route
 * reach the user through `Repo/ConflictPrOpened` instead.
 */
export function createIntegrationService(wiring: IIntegrationWiring): IntegrationService {
  const gitRepositoryService = new GitRepositoryService(wiring.runner, gitExecutable);
  const generatedBranchService = new GeneratedBranchService(wiring.runner, gitExecutable);
  const gitBranchService = new GitBranchService(wiring.runner, gitExecutable);
  const localReviewHost = new LocalGitHost(() => undefined);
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
    createIntegrationChainService: (reviewHost?: IReviewRequestHost) =>
      new IntegrationChainService(
        {
          git: gitRepositoryService,
          branches: gitBranchService,
          generatedBranchService,
          mergeChain: new MergeChainService(gitRepositoryService),
          invariant: new CustomCodeInvariantService(gitRepositoryService),
          conflictReview: new ConflictReviewService(
            gitRepositoryService,
            gitBranchService,
            reviewHost ?? localReviewHost,
          ),
        },
        new ConflictResolutionService(
          mergeGrammarSources,
          new ToolchainService(new EnvService()),
          wiring.runner,
        ),
      ),
    shippedTargets: wiring.shippedTargets,
    generatorVersion: wiring.generatorVersion,
  });
}
