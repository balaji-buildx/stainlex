import type { DomainException } from '@stainlex/diagnostics';
import type { IAdoptionOpenReleasePullRequest, IAdoptionPush } from '@stainlex/migrate';

/**
 * What an `adopt --push` run read from and sent to the forge.
 */
export interface IAdoptionForgeOutcome {
  /** The open release PRs step 7 ages; empty when the forge was not reached or refused. */
  openReleasePullRequests: readonly IAdoptionOpenReleasePullRequest[];
  /** What was pushed and the PR found or opened; `null` when the push failed. */
  push: IAdoptionPush | null;
  /** The deliberate failure that stopped the push or the conflict review; `null` when none. */
  pushFailure: DomainException | null;
}
