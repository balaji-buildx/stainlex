import type { DiagnosticCollector, ISuppressionRule } from '@stainlex/diagnostics';

import type { BuildStage } from '../enums/build-stage.enum.js';

/**
 * The state one run carries from stage to stage.
 */
export interface IBuildRun {
  /** Gathers the run's findings. */
  collector: DiagnosticCollector;
  /** The `diagnostics.ignored` rules, filled once the config is validated. */
  suppressionRules: ISuppressionRule[];
  /** The last stage the run was asked to reach. */
  lastStage: BuildStage;
  /**
   * What every path the run reports is made relative to: the start directory, absolute and POSIX,
   * until discovery returns, then the workspace root.
   */
  rootDirectory: string;
}
