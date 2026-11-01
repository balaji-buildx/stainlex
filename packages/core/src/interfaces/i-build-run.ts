import type { DiagnosticCollector, ISuppressionRule } from '@stainlex/diagnostics';

import type { BuildStage } from '../enums/build-stage.enum.js';
import type { IRelativePathScope } from './i-relative-path-scope.js';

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
   * What every path the run reports is made relative to, and the paths its messages may name:
   * from the start directory until discovery returns, then from the workspace.
   */
  pathScope: IRelativePathScope;
  /**
   * The local files the run has read so far, absolute and POSIX: the workspace file, the config
   * and the root specs once discovery returns, then every file the specs' `$ref`s reached.
   */
  inputPaths: string[];
  /** Whether `inputPaths` is complete: discovery returned and the spec loaded. */
  areInputPathsComplete: boolean;
}
