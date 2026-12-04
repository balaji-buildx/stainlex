import type { ITargetWriter } from '@stainlex/writer-kit';

import type { CheckCommandRunnerService } from '../services/check-command-runner.service.js';

/**
 * What a target writer's check-only configs are built from: the registered writers, and the check
 * runner that finds each target's installed toolchain packages, which those configs name.
 */
export interface IWriterCheckWiring {
  /** Finds each target's installed toolchain packages, which its check-only configs name. */
  checkCommandRunnerService: CheckCommandRunnerService;
  /** The registered writers, whose lint step is their target's type-check. */
  writers: readonly ITargetWriter[];
}
