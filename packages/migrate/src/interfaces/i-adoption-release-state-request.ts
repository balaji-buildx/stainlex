import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IAdoptionLayout } from './i-adoption-layout.js';
import type { IAdoptionOpenReleasePullRequest } from './i-adoption-open-release-pull-request.js';

/**
 * What `adopt`'s release-state step (step 7) reads.
 */
export interface IAdoptionReleaseStateRequest {
  /** The scratch clone; the user's repository is never read here (P5). */
  repositoryPath: string;
  /** The layout, whose `integratedRef` is N0, where the release files are read. */
  layout: IAdoptionLayout;
  /** The repository's open release PRs; empty when the forge was not asked or holds none. */
  openReleasePullRequests: readonly IAdoptionOpenReleasePullRequest[];
  /** Receives `Release/UnsupportedOption` and `Adoption/StaleReleasePr`. */
  collector: DiagnosticCollector;
}
