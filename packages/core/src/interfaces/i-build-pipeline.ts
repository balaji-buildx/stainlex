import type { BuildService } from '../services/build.service.js';
import type { ITargetBuildWiring } from './i-target-build-wiring.js';

/**
 * One build pipeline over a set of writers (ruling ON-22): its check runner and target builds,
 * and the build service that runs them. Unconfirmed name.
 */
export interface IBuildPipeline extends ITargetBuildWiring {
  /** Runs `init`, `build`, `lint`, `watch` or a conformance fixture's build over the writers. */
  buildService: BuildService;
}
