import type { DomainException } from '@stainlex/diagnostics';
import type {
  IAdoptionOpenReleasePullRequest,
  IAdoptionPush,
  IAdoptionReleaseState,
} from '@stainlex/migrate';

/**
 * What the end of an `adopt` run read and sent: step 7's release state, read before the push so
 * its Errors refuse it, and step 9.
 */
export interface IAdoptionClosing {
  /** The open release PRs step 7 ages; empty without `--push`, or when the forge refused. */
  openReleasePullRequests: readonly IAdoptionOpenReleasePullRequest[];
  /** Step 7; `null` when the layout step refused the repository. */
  releaseState: IAdoptionReleaseState | null;
  /** What was pushed and the PR found or opened; `null` without `--push`, or when it failed. */
  push: IAdoptionPush | null;
  /** The deliberate failure that stopped the push or the conflict review; `null` when none. */
  pushFailure: DomainException | null;
}
