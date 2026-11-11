import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IIntegrationClone } from './i-integration-clone.js';
import type { ITargetBuildInputs } from './i-target-build-inputs.js';

/**
 * The state of one `--integrate` run, shared by its commit steps.
 */
export interface IIntegrationRun {
  /** The write-targets stage's inputs: the SDK model holds the spec and config hashes. */
  readonly inputs: ITargetBuildInputs;
  /** Each built target's clone, in the workspace's order. */
  readonly clones: readonly IIntegrationClone[];
  /** `--push`: push `generated` to `origin` after each commit. */
  readonly isPushing: boolean;
  /** Receives the `Repo/KeepFileKept` notes. */
  readonly collector: DiagnosticCollector;
}
