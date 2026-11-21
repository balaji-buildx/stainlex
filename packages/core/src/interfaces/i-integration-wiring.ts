import type { IProcessRunner } from '@stainlex/writer-kit';

import type { TargetBuildService } from '../services/target-build.service.js';

/**
 * What `createIntegrationService` is given by the composition root.
 */
export interface IIntegrationWiring {
  /**
   * The one child-process service, which runs every git command, and the Go merge's `go` and
   * `gofmt`.
   */
  runner: IProcessRunner;
  /** Builds and checks each target. */
  targetBuildService: TargetBuildService;
  /** The registered writers' targets. */
  shippedTargets: readonly string[];
  /** The generator's version. */
  generatorVersion: string;
}
