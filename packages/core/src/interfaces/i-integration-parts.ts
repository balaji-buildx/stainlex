import type {
  GeneratedCommitService,
  IntegrationChainService,
  IReviewRequestHost,
  ProductionCloneService,
} from '@stainlex/repo';

import type { TargetBuildService } from '../services/target-build.service.js';

/**
 * The collaborators of `IntegrationService`, grouped so the constructor stays within the parameter
 * cap.
 */
export interface IIntegrationParts {
  /** Builds and checks each target, into the scratch directory. */
  targetBuildService: TargetBuildService;
  /** Refuses an output path that is not a clone of the target's production repository. */
  productionCloneService: ProductionCloneService;
  /** Commits a built tree onto `generated`. */
  generatedCommitService: GeneratedCommitService;
  /**
   * Makes the merge chain that finds each clone's integrated branch and carries the generated
   * commits onto it (F37), with the conflict review on the given forge, or on the local host when
   * none is given.
   */
  createIntegrationChainService: (reviewHost?: IReviewRequestHost) => IntegrationChainService;
  /** The registered writers' targets: only these are built, so only these need a clone. */
  shippedTargets: readonly string[];
  /** The generator's version, recorded in each generated commit. */
  generatorVersion: string;
}
