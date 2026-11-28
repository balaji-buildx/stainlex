import type { IDiagnostic } from '@stainlex/diagnostics';
import type { IHunkFingerprint } from '@stainlex/repo';

import type { IAdoptionDrift } from './i-adoption-drift.js';
import type { IAdoptionInvariant } from './i-adoption-invariant.js';
import type { IAdoptionOpenReleasePullRequest } from './i-adoption-open-release-pull-request.js';
import type { IAdoptionReleaseState } from './i-adoption-release-state.js';
import type { IAdoptionRun } from './i-adoption-run.js';

/**
 * What one adoption report is written from: the step results of the run, and its final findings.
 */
export interface IAdoptionReportRequest {
  /** Steps 0 to 3: the layout, the preconditions, the pinning trace and the regeneration. */
  run: IAdoptionRun;
  /** Step 4's classified drift, or `null` when it did not run. */
  drift: IAdoptionDrift | null;
  /**
   * Every hunk of the drift D = diff(G0, T1), as `GitRepositoryService.fingerprintHunks` reads
   * them; the report counts each hunk in its file's class. Empty when the drift did not run.
   */
  driftHunks: readonly IHunkFingerprint[];
  /** Step 6's invariant, or `null` when it did not run. */
  invariant: IAdoptionInvariant | null;
  /** Step 7's release state, or `null` when it did not run. */
  releaseState: IAdoptionReleaseState | null;
  /** The open release PRs, as read from the forge; empty when none were read. */
  openReleasePullRequests: readonly IAdoptionOpenReleasePullRequest[];
  /**
   * The ids of the hosted rows (`H5`) the run verified by comparison; every other row keeps its
   * default mark. Absent when nothing was verified.
   */
  verifiedHostedServiceIds?: readonly string[];
  /**
   * The run's diagnostics after `diagnostics.ignored` was applied, in the collector's order and with
   * paths relative to the repository.
   */
  diagnostics: readonly IDiagnostic[];
}
