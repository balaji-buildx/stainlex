import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';

import {
  generatedConflictBranch,
  integratedConflictBranch,
  reviewBaselineRef,
  reviewPicksRef,
} from '../constants/conflict-review.constant.js';
import { productionRemote } from '../constants/generated-commit.constant.js';
import { ConflictReviewNotResumableException } from '../exceptions/conflict-review-not-resumable.exception.js';
import { CustomCommitAfterResolutionException } from '../exceptions/custom-commit-after-resolution.exception.js';
import type { IBranchTip } from '../interfaces/i-branch-tip.js';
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
 * - With no record for the review (a fresh clone), a resolution also counts as checked when
 *   `origin`'s integrated branch contains it: while a review is open, only the build that closes
 *   it pushes the integrated branch, after the invariant passed, and a pause never pushes it
 *   (ON-52). A recorded baseline always wins over that signal.
 * - {@link reviewPicksRef} names the newest pick made on top of an unchecked resolution, so a
 *   rerun tells the build's own commits from anyone else's by commit, not by trailer (ON-48).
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
   *   - it contains the resolution, and the record names the resolution (checked): `null`;
   *   - it contains the resolution, and the record is a baseline (an earlier run stopped before
   *     the check): the recorded tip, whatever `origin` holds (ON-48). A Fatal resets the
   *     integrated branch there and never further back;
   *   - it contains the resolution, there is no record for this review, and `origin`'s integrated
   *     branch contains the resolution (ON-45's recovery): `null`.
   * @throws ConflictReviewNotResumableException when the resolution does not contain the
   *   integrated tip (merge the integrated branch into it first), or the integrated branch contains
   *   a resolution that nothing shows as checked and no baseline is recorded for it.
   * @throws CustomCommitAfterResolutionException when the integrated branch holds commits after an
   *   unchecked resolution that are not picks this build recorded (ON-45, ON-48): nothing is
   *   checked or reset.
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
    if (recorded === mergedTip) {
      return null;
    }
    const baseline = await this.findBaselineOf(repositoryPath, review, mergedTip, recorded);
    if (baseline !== null) {
      await this.assertOnlyPickedCommits(chain, mergedTip);
      return baseline;
    }
    if (await this.isOnRemote(chain, mergedTip)) {
      return null;
    }
    throw new ConflictReviewNotResumableException(
      repositoryPath,
      `'${integratedBranch}' already contains the merged review, but nothing shows that its ` +
        `custom code was checked: '${reviewBaselineRef}' records no baseline for it, and ` +
        `'${productionRemote}/${integratedBranch}' does not contain the merge. Run 'git fetch ` +
        `${productionRemote}' and build again; if it stops here again and the resolution is ` +
        `right as it stands, delete '${integratedConflictBranch}' and '${generatedConflictBranch}' ` +
        `(in this clone and on '${productionRemote}'), run 'git fetch --prune ` +
        `${productionRemote}', and build again`,
    );
  }

  /**
   * Tells whether a merged review's resolution is already integrated and checked: the integrated
   * branch contains it and {@link reviewBaselineRef} names it (ON-45), as {@link resume} returns
   * `null` for. A kept review in that state is not vetted again (570-V fix round 2).
   *
   * @param chain - the clone and its integrated branch.
   * @param review - the review, with its merged tip, or `null` when there is none.
   * @returns `false` with no review, an unmerged one, or a resolution not yet integrated or checked.
   */
  async isResolutionChecked(
    chain: IIntegrationChainRequest,
    review: IConflictReviewState | null,
  ): Promise<boolean> {
    const { repositoryPath, integratedBranch } = chain;
    const mergedTip = review?.mergedTip ?? null;
    if (mergedTip === null) {
      return false;
    }
    const recorded = await this.branches.findTip(repositoryPath, reviewBaselineRef);
    const tip = await this.git.resolveRevision(repositoryPath, `refs/heads/${integratedBranch}`);
    return (
      recorded === mergedTip && (await this.branches.isAncestor(repositoryPath, mergedTip, tip))
    );
  }

  /**
   * Records a pick a resume just made on top of a resolution that is not checked yet, so a rerun
   * after an interruption knows the commit is the build's own (ON-48).
   *
   * @param repositoryPath - the clone's working directory.
   * @param pick - the integrated commit the cherry-pick made: the integrated branch's new tip.
   * @returns once {@link reviewPicksRef} names it.
   * @throws GitCommandFailedException when the record moved meanwhile.
   * @remarks The pick and its record are two ref updates. A run that stops between them leaves the
   *   pick unrecorded, and the rerun refuses it as a custom commit: a refusal, never a reset.
   */
  async recordPick(repositoryPath: string, pick: string): Promise<void> {
    const picked = await this.branches.findTip(repositoryPath, reviewPicksRef);
    await this.branches.updateBranches(repositoryPath, [
      { branch: reviewPicksRef, expectedTip: picked, target: pick },
    ]);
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
   * @throws ConflictReviewNotResumableException when a review branch holds a commit the integrated
   *   branch lacks: nothing is deleted that is not already integrated (ON-48).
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
    await this.assertReviewIntegrated(chain, review);
    await this.branches.deleteRemoteBranches(
      repositoryPath,
      productionRemote,
      review.remoteBranches,
    );
    const records = await this.findRecords(repositoryPath);
    const deletions = [...review.localBranches, ...records].map(({ branch, tip }) => ({
      branch,
      expectedTip: tip,
      target: null,
    }));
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
    const picked = await this.branches.findTip(repositoryPath, reviewPicksRef);
    await this.branches.updateBranches(repositoryPath, [
      { branch: reviewBaselineRef, expectedTip: recorded, target: tip },
      { branch: integratedBranch, expectedTip: tip, target: mergedTip },
      ...(picked === null ? [] : [{ branch: reviewPicksRef, expectedTip: picked, target: null }]),
    ]);
  }

  /**
   * Finds the review's local records that exist.
   *
   * @param repositoryPath - the clone's working directory.
   * @returns {@link reviewBaselineRef} and {@link reviewPicksRef}, each with the commit it names.
   */
  private async findRecords(repositoryPath: string): Promise<IBranchTip[]> {
    const refs = [reviewBaselineRef, reviewPicksRef];
    const tips = await Promise.all(refs.map((ref) => this.branches.findTip(repositoryPath, ref)));
    return refs.flatMap((branch, index) => {
      const tip = tips[index] ?? null;
      return tip === null ? [] : [{ branch, tip }];
    });
  }

  /**
   * Refuses to close a review while one of its branches, here or on `origin`, holds a commit the
   * integrated branch lacks: deleting that branch would leave the commit on no branch (ON-48, P5).
   *
   * @param chain - the clone and its integrated branch.
   * @param review - the review, with its branches at the tips read.
   * @throws ConflictReviewNotResumableException naming the branch and its tip.
   */
  private async assertReviewIntegrated(
    chain: IIntegrationChainRequest,
    review: IConflictReviewState,
  ): Promise<void> {
    const { repositoryPath, integratedBranch } = chain;
    for (const { branch, tip } of [...review.localBranches, ...review.remoteBranches]) {
      const integratedRef = `refs/heads/${integratedBranch}`;
      if (!(await this.branches.isAncestor(repositoryPath, tip, integratedRef))) {
        throw new ConflictReviewNotResumableException(
          repositoryPath,
          `'${branch}' is at ${tip}, which '${integratedBranch}' does not contain, so the review ` +
            `is not closed and nothing was deleted; merge '${integratedBranch}' into ` +
            `'${integratedConflictBranch}', push it, and build again`,
        );
      }
    }
  }

  /**
   * Tells whether `origin`'s integrated branch, as its remote-tracking ref shows it, contains the
   * resolution. A stale ref only lags, and while a review is open only its close pushes the
   * integrated branch (ON-52); so `true` means a build checked it, or someone pushed it by hand.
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
   * Finds the baseline an interrupted resume left for this review.
   *
   * @param repositoryPath - the clone's working directory.
   * @param review - the merged review.
   * @param mergedTip - the resolution.
   * @param recorded - the commit {@link reviewBaselineRef} holds, or `null`.
   * @returns the record, when it lies between the tip the review was opened on and the resolution;
   *   else `null`. A record left by another review does not, and counts as no record.
   */
  private async findBaselineOf(
    repositoryPath: string,
    review: IConflictReviewState,
    mergedTip: string,
    recorded: string | null,
  ): Promise<string | null> {
    const openedOn = await this.git.resolveRevision(repositoryPath, `${review.openingMerge}^1`);
    const isBaseline =
      recorded !== null &&
      (await this.branches.isAncestor(repositoryPath, openedOn, recorded)) &&
      (await this.branches.isAncestor(repositoryPath, recorded, mergedTip));
    return isBaseline ? recorded : null;
  }

  /**
   * Refuses when the integrated branch holds commits after an unchecked resolution that are not
   * the picks this build recorded: the invariant would report them as changes the integration
   * made, and its reset would take them off the branch (ON-45, ON-48, P5).
   *
   * @param chain - the clone and its integrated branch.
   * @param mergedTip - the resolution. It and everything merged into it are never listed, so a good
   *   resolution is never refused; only first-parent commits made on top of it are read.
   * @throws CustomCommitAfterResolutionException naming each first-parent commit that
   *   {@link reviewPicksRef} does not contain. Commits are compared by hash, never by trailer, so
   *   a pick someone amended is refused too.
   */
  private async assertOnlyPickedCommits(
    chain: IIntegrationChainRequest,
    mergedTip: string,
  ): Promise<void> {
    const { repositoryPath, integratedBranch } = chain;
    const picked = await this.branches.findTip(repositoryPath, reviewPicksRef);
    const isPickedOnResolution =
      picked !== null && (await this.branches.isAncestor(repositoryPath, mergedTip, picked));
    const customCommits = await this.git.history.listCommitsAfter(
      repositoryPath,
      `refs/heads/${integratedBranch}`,
      isPickedOnResolution ? picked : mergedTip,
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
