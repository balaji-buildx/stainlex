import type { CheckCommandRunnerService } from '../services/check-command-runner.service.js';
import type { TargetBuildService } from '../services/target-build.service.js';

/**
 * What `createTargetBuildWiring` returns: the check runner and the target build service built over it.
 */
export interface ITargetBuildWiring {
  /** Runs each target's check commands; the conformance run resolves installed packages through it too. */
  checkCommandRunnerService: CheckCommandRunnerService;
  /** Writes each enabled, shipped target. */
  targetBuildService: TargetBuildService;
}
