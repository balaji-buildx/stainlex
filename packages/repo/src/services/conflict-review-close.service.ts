import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';

import {
  generatedConflictBranch,
  integratedConflictBranch,
  reviewBaselineRef,
} from '../constants/conflict-review.constant.js';
import {
  generatedCommitTrailerKey,
  productionRemote,
} from '../constants/generated-commit.constant.js';
import { ConflictReviewNotResumableException } from '../exceptions/conflict-review-not-resumable.exception.js';
import { CustomCommitAfterResolutionException } from '../exceptions/custom-commit-after-resolution.exception.js';
import type { IConflictReviewState } from '../interfaces/i-conflict-review-state.js';
import type { IIntegrationChainRequest } from '../interfaces/i-integration-chain-request.js';
import type { GitBranchService } from './git-branch.service.js';
import type { GitRepositoryService } from './git-repository.service.js';

/**
 * Takes a merged conflict review to its close (F37 merge chain, the resume; ON-44, ON-45): moves the
 * integrated branch onto the resolution, tells whether the resolution's custom code still has to be
 * checked, records that it was, and deletes the review's branches.
 *
 * @remarks
 * Reached through `ConflictReviewService.closing`. Stainlex-own, UNCONFIRMED against Stainless.
 * - {@link reviewBaselineRef} is the review's one local record. Before the resolution is checked it
 *   names the integrated tip from just before the fast-forward; once the invariant held it names
 *   the resolution itself, which marks the resolution as checked.
 * - A resolution also counts as checked when `origin`'s integrated branch contains it, because the
 *   integrated branch is pushed only after the invariant held. That covers a clone with no record:
 *   a fresh one, or one whose earlier run pushed and then failed to delete the review.
 * - A review is closed only under `--push`, `origin` first and the clone after, so the clone never
 *   forgets a review `origin` still holds. Without `--push` everything is kept.
 * - No refusal asks the user to rewind the integrated branch, which may already be pushed.
 */
export class ConflictReviewCloseService {
  /**
   * @param git - reads revisions, trailers and first-parent history.
   * @param branches - reads tips and ancestry, and moves and deletes branches.
   */
  constructor(
    private readonly git: GitRepositoryService,
    private readonly branches: GitBranchService,
  ) {}

  /**
   * Brings the integrated branch onto the merged review, and finds what the resolution's custom
   * code is checked against.
   *
   * @param chain - the clone and its integrated branch.
   * @param review - the merged review.
   * @param mergedTip - the merged review's tip: the resolution.
   * @returns the custom-code baseline, or `null` when the resolution was already checked and this
   *   run is an ordinary one:
   *   - the integrated branch does not contain the resolution yet: its tip is recorded in
   *     {@link reviewBaselineRef} and it fast-forwards, in one ref transaction (ON-44). The baseline
   *     is that tip, so custom commits that reached it while the review was open count as accepted;
   *   - it contains the resolution, which is checked (see the class remarks): `null`;
   *   - it contains the resolution, unchecked (an earlier run stopped in between): the recorded
   *     tip. A Fatal resets the integrated branch there and never further back.
   * @throws ConflictReviewNotResumableException when the resolution does not contain the
   *   integrated tip (merge the integrated branch into it first), or the integrated branch contains
   *   an unchecked resolution and no valid baseline is recorded.
   * @throws CustomCommitAfterResolutionException when the integrated branch holds commits after an
   *   unchecked resolution that stainlex did not pick (ON-45): nothing is checked or reset.
   * @throws GitCommandFailedException when the integrated branch is checked out or moved meanwhile.
   */
  async resume(
    chain: IIntegrationChainRequest,
    review: IConflictReviewState,
    mergedTip: string,
  ): Promise<string | null> {
    const { repositoryPath, integratedBranch } = chain;
    const tip = await this.git.resolveRevision(repositoryPath, `refs/heads/${integratedBranch}`);
    const recorded = await this.branches.findTip(repositoryPath, reviewBaselineRef);
    if (!(await this.branches.isAncestor(repositoryPath, mergedTip, tip))) {
      await this.fastForward(chain, tip, mergedTip, recorded);
      return tip;
    }
    if (recorded === mergedTip || (await this.isOnRemote(chain, mergedTip))) {
      return null;
    }
    const baseline = await this.requireRecordedBaseline(chain, review, mergedTip, recorded);
    await this.assertOnlyPickedCommits(chain, mergedTip);
    return baseline;
  }

  /**
   * Records that the resolution's custom code was checked, by pointing {@link reviewBaselineRef} at
   * it. A later run then treats commits on the integrated branch as ordinary custom code instead of
   * checking them against the review (ON-45).
   *
   * @param repositoryPath - the clone's working directory.
   * @param mergedTip - the resolution the invariant held for.
   * @returns once the record names it.
   * @throws GitCommandFailedException when the record moved meanwhile.
   */
  async markChecked(repositoryPath: string, mergedTip: string): Promise<void> {
    const recorded = await this.branches.findTip(repositoryPath, reviewBaselineRef);
    if (recorded !== mergedTip) {
      await this.branches.updateBranches(repositoryPath, [
        { branch: reviewBaselineRef, expectedTip: recorded, target: mergedTip },
      ]);
    }
  }

  /**
   * Closes a checked review under `--push`: deletes its branches on `origin`, each with a lease on
   * the tip that was read, and only then the local branches and the record (ON-45). Without
   * `--push` it keeps all of them and raises `Repo/ConflictPrCloseDeferred`.
   *
   * @param chain - the clone, its target and the flags. Under `--push` the integrated branch must
   *   already be pushed, so `origin` never loses the review before it has the resolution.
   * @param review - the review, with its local branches and the ones `origin` has, at the tips read.
   * @param collector - receives the Note when the close is left for a `--push` run.
   * @returns whether the review is closed.
   * @throws GitCommandFailedException when `origin` refuses, a branch moved after it was read (it is
   *   never skipped, and the lease refuses a move in a race), or a local branch is checked out. The
   *   local branches and the record are then still there, and the next `--push` run closes them.
   */
  async close(
    chain: IIntegrationChainRequest,
    review: IConflictReviewState,
    collector: DiagnosticCollector,
  ): Promise<boolean> {
    const { repositoryPath } = chain;
    if (!chain.isPushing) {
      collector.add({
        code: 'Repo/ConflictPrCloseDeferred',
        severity: DiagnosticSeverity.note,
        message:
          `The conflict review from '${generatedConflictBranch}' into '${integratedConflictBranch}' ` +
          `is integrated on '${chain.integratedBranch}', but it stays open: its branches and ` +
          `'${reviewBaselineRef}' are kept, because a review is closed only once '${productionRemote}' ` +
          'no longer holds it.',
        location: { spec: null, config: null, surface: null },
        target: chain.target,
        fix:
          "Run 'stainlex build --integrate --push': it pushes the integrated branch, then deletes " +
          `the review's branches on '${productionRemote}' and in this clone.`,
      });
      return false;
    }
    await this.branches.deleteRemoteBranches(
      repositoryPath,
      productionRemote,
      review.remoteBranches,
    );
    const recorded = await this.branches.findTip(repositoryPath, reviewBaselineRef);
    const deletions = [
      ...review.localBranches,
      ...(recorded === null ? [] : [{ branch: reviewBaselineRef, tip: recorded }]),
    ].map(({ branch, tip }) => ({ branch, expectedTip: tip, target: null }));
    if (deletions.length > 0) {
      await this.branches.updateBranches(repositoryPath, deletions);
    }
    return true;
  }

  /**
   * Records the integrated tip and fast-forwards the integrated branch to the resolution, in one
   * compare-and-swap ref transaction.
   *
   * @param chain - the clone and its integrated branch.
   * @param tip - the integrated tip, which becomes the recorded baseline.
   * @param mergedTip - the resolution.
   * @param recorded - the commit {@link reviewBaselineRef} holds now, or `null`.
   * @throws ConflictReviewNotResumableException when the resolution does not contain `tip`.
   */
  private async fastForward(
    chain: IIntegrationChainRequest,
    tip: string,
    mergedTip: string,
    recorded: string | null,
  ): Promise<void> {
    const { repositoryPath, integratedBranch } = chain;
    if (!(await this.branches.isAncestor(repositoryPath, tip, mergedTip))) {
      throw new ConflictReviewNotResumableException(
        repositoryPath,
        `'${integratedBranch}' has commits the merged review lacks; merge '${integratedBranch}' ` +
          `into '${integratedConflictBranch}' first`,
      );
    }
    await this.branches.updateBranches(repositoryPath, [
      { branch: reviewBaselineRef, expectedTip: recorded, target: tip },
      { branch: integratedBranch, expectedTip: tip, target: mergedTip },
    ]);
  }

  /**
   * Tells whether `origin`'s integrated branch, as its remote-tracking ref shows it, contains the
   * resolution. A stale ref only lags, so `true` is never wrong.
   *
   * @param chain - the clone and its integrated branch.
   * @param mergedTip - the resolution.
   * @returns whether the resolution was pushed.
   */
  private async isOnRemote(chain: IIntegrationChainRequest, mergedTip: string): Promise<boolean> {
    const { repositoryPath, integratedBranch } = chain;
    const remoteTip = await this.branches.findTip(
      repositoryPath,
      `refs/remotes/${productionRemote}/${integratedBranch}`,
    );
    return remoteTip !== null && this.branches.isAncestor(repositoryPath, mergedTip, remoteTip);
  }

  /**
   * Returns the baseline an interrupted resume recorded, for a resolution the integrated branch
   * already contains and nothing shows as checked.
   *
   * @param chain - the clone and its integrated branch.
   * @param review - the merged review.
   * @param mergedTip - the resolution.
   * @param recorded - the commit {@link reviewBaselineRef} holds, or `null`.
   * @returns the recorded tip, when it lies between the review's opening and the resolution.
   * @throws ConflictReviewNotResumableException when there is no such record: the baseline is never
   *   guessed (ON-44), and the remedy never rewinds the integrated branch (ON-45).
   */
  private async requireRecordedBaseline(
    chain: IIntegrationChainRequest,
    review: IConflictReviewState,
    mergedTip: string,
    recorded: string | null,
  ): Promise<string> {
    const { repositoryPath, integratedBranch } = chain;
    const openedOn = await this.git.resolveRevision(repositoryPath, `${review.openingMerge}^1`);
    const isRecordValid =
      recorded !== null &&
      (await this.branches.isAncestor(repositoryPath, openedOn, recorded)) &&
      (await this.branches.isAncestor(repositoryPath, recorded, mergedTip));
    if (recorded === null || !isRecordValid) {
      throw new ConflictReviewNotResumableException(
        repositoryPath,
        `'${integratedBranch}' already contains the merged review, but nothing shows that its ` +
          `custom code was checked: '${reviewBaselineRef}' records no baseline for it, and ` +
          `'${productionRemote}/${integratedBranch}' does not contain the merge. Run 'git fetch ` +
          `${productionRemote}' and build again; if it stops here again and the resolution is ` +
          `right as it stands, delete '${integratedConflictBranch}' and '${generatedConflictBranch}' ` +
          `(in this clone and on '${productionRemote}') and build again`,
      );
    }
    return recorded;
  }

  /**
   * Refuses when the integrated branch holds commits after an unchecked resolution that stainlex
   * did not pick: the invariant would report them as changes the integration made, and its reset
   * would take them off the branch (ON-45, P5).
   *
   * @param chain - the clone and its integrated branch.
   * @param mergedTip - the resolution. It and everything merged into it are never listed, so a good
   *   resolution is never refused; only first-parent commits made on top of it are read.
   * @throws CustomCommitAfterResolutionException naming each such commit that carries no
   *   `Stainlex-Generated-Commit` trailer (every pick carries one).
   */
  private async assertOnlyPickedCommits(
    chain: IIntegrationChainRequest,
    mergedTip: string,
  ): Promise<void> {
    const { repositoryPath, integratedBranch } = chain;
    const { history } = this.git;
    const integratedRef = `refs/heads/${integratedBranch}`;
    const commits = await history.listCommitsAfter(repositoryPath, integratedRef, mergedTip);
    const trailers = await Promise.all(
      commits.map((commit) => history.readTrailers(repositoryPath, commit)),
    );
    const customCommits = commits.filter(
      (_, index) => !(trailers[index] ?? []).some(({ key }) => key === generatedCommitTrailerKey),
    );
    if (customCommits.length > 0) {
      throw new CustomCommitAfterResolutionException(
        repositoryPath,
        integratedBranch,
        customCommits,
      );
    }
  }
}
