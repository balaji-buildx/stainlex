import {
  generatedBranch,
  type IGitCommitMessage,
  type IReviewRequest,
  type IRevertOutcome,
  RevertStatus,
  ReviewRequestState,
} from '@stainlex/repo';

import {
  adoptionReviewBranch,
  adoptionRevertBranch,
  adoptionRevertSubject,
  adoptionRevertTrailerKey,
} from '../constants/adoption-rollback.constant.js';
import { AdoptionAlreadyRevertedException } from '../exceptions/adoption-already-reverted.exception.js';
import { AdoptionRevertBranchTakenException } from '../exceptions/adoption-revert-branch-taken.exception.js';
import { AdoptionRevertConflictException } from '../exceptions/adoption-revert-conflict.exception.js';
import type { IAdoptionRollback } from '../interfaces/i-adoption-rollback.js';
import type { IAdoptionRollbackParts } from '../interfaces/i-adoption-rollback-parts.js';
import type { IAdoptionRollbackRequest } from '../interfaces/i-adoption-rollback-request.js';
import type { IAdoptionRollbackState } from '../interfaces/i-adoption-rollback-state.js';
import type { IAdoptionWorkspace } from '../interfaces/i-adoption-workspace.js';
import { AdoptionRollbackStateService } from './adoption-rollback-state.service.js';

/**
 * Undoes an adoption by the three paths of M7 design appendix §C, each of which leaves G0's tree
 * on `generated`, and none of which force-pushes.
 *
 * @remarks
 * - **Before `--push`:** the scratch clone is deleted. Nothing else changed: the user's repository
 *   and its remote still hold G0 and N0.
 * - **After `--push`, before the PR to the integrated branch merges:** in §C's order, the open
 *   adoption PR (`stainlex/adopt` at N1) is closed, then a revert commit (tree G0, only parent G1,
 *   `chore(internal): revert stainlex adoption`) is pushed onto `generated` as a fast-forward.
 *   Last, the remote `stainlex/adopt` is deleted while it is still at N1 (a plain `push --delete`,
 *   read first; coordinator ruling on task 626 I-3), so a re-adoption's `--push` finds no stale
 *   branch. One a reviewer moved is left as it is.
 * - **After the merge:** the same revert commit on `generated`, plus a revert PR on the integrated
 *   branch: N1's change undone on top of the integrated tip, so commits made after the merge stay
 *   (P5), whether the PR was merged, squashed or rebased. The merge is told by N1 being reachable
 *   from the integrated tip, or by an adoption PR whose head is N1 being merged. A PR with another
 *   head (an earlier adoption's) is ignored. A host that knows no head commit and no merged state
 *   (`LocalGitHost`) reads a squash merge as not merged: `generated` is still reverted, but no
 *   revert PR is proposed (UNCONFIRMED).
 * - **Finished.** Once N1's revert has landed on the integrated branch (a merged revert PR, or the
 *   trailer naming N1 reachable from the integrated tip), a re-run makes no new revert there and
 *   proposes nothing; `generated` is only checked, and pushed if an earlier run did not.
 * - **Resumable.** Each rollback commit carries `Stainlex-Adoption-Revert: <reverted commit>`. A
 *   re-run that finds its own revert on `generated` or its own `stainlex/revert-adopt` (remote or
 *   local) reuses it rather than refusing, pushes only what the remote lacks, closes the adoption
 *   PR only while it is open, and opens the revert PR only when none is open.
 * - Every commit is made locally first, and the push is fast-forward only and atomic
 *   (`--atomic`, so the remote takes both branches or neither): there is never a `--force`,
 *   `--force-with-lease` or `+` refspec. Both commits are `chore`, so release state is untouched.
 * - The revert branch's name, the trailer and the revert PR's wording are stainlex's own
 *   (UNCONFIRMED). An adoption whose D went through the conflict review has no N1 to revert: only
 *   `generated` is reverted then, and the review's own PRs are the user's to close.
 */
export class AdoptionRollbackService {
  /** Reads the remote's state and recognises the rollback's own reverts. */
  private readonly states: AdoptionRollbackStateService;

  /**
   * @param parts - the workspace service, git, and the forge's review requests.
   */
  constructor(private readonly parts: IAdoptionRollbackParts) {
    this.states = new AdoptionRollbackStateService(parts);
  }

  /**
   * Rolls back before `--push`: deletes the scratch clone.
   *
   * @param workspace - the scratch clone of the run.
   * @returns once it is gone.
   * @throws Error from the file system when the clone cannot be deleted.
   */
  discardWorkspace(workspace: IAdoptionWorkspace): Promise<void> {
    return this.parts.adoptionWorkspaceService.rollback(workspace);
  }

  /**
   * Rolls back after `--push`: closes the open adoption PR, or, once it merged, prepares a revert
   * of N1 on the integrated branch; reverts `generated` to G0's tree; pushes both atomically, and
   * proposes the revert PR. A re-run after any partial failure resumes.
   *
   * @param request - the clone with the remote, the integrated branch and step 5's commits.
   * @returns the revert commits, the closed or proposed PR, and whether the rollback had already
   *   finished on the integrated branch.
   * @throws AdoptionGeneratedMovedException when `generated`, on the remote or locally, is past G1
   *   and not this rollback's revert; nothing is committed or pushed.
   * @throws AdoptionRevertBranchTakenException when `stainlex/revert-adopt` exists and is not this
   *   adoption's revert; nothing is committed or pushed.
   * @throws AdoptionRevertConflictException when N1's revert conflicts with the integrated tip;
   *   nothing is pushed.
   * @throws PushRejectedException when the remote keeps refusing the fast-forward.
   * @throws ForgeRequestFailedException when the forge refuses; a re-run resumes.
   */
  async revertPushed(request: IAdoptionRollbackRequest): Promise<IAdoptionRollback> {
    const state = await this.states.readRemoteState(request);
    const remoteRevert = await this.states.findRemoteGeneratedRevert(
      request,
      state.remoteGenerated,
    );
    const localGenerated = await this.parts.gitBranchService.findTip(
      request.repositoryPath,
      `refs/heads/${generatedBranch}`,
    );
    const localRevert = await this.states.findLocalGeneratedRevert(
      request,
      localGenerated,
      remoteRevert,
    );
    const isFinished = await this.states.isIntegratedReverted(request, state);
    const mergedCommit = isFinished ? null : await this.states.findMergedAdoption(request, state);
    const closedRequest = mergedCommit === null ? await this.closeAdoptionRequest(state) : null;
    const integratedRevert =
      mergedCommit === null
        ? null
        : await this.prepareIntegratedRevert(request, state, mergedCommit);
    const generatedRevert =
      remoteRevert ?? localRevert ?? (await this.commitGeneratedRevert(request));
    await this.moveLocalBranch(request, generatedBranch, localGenerated, generatedRevert);
    await this.pushReverts(request, state, generatedRevert, integratedRevert);
    await this.deleteReviewBranch(request, isFinished, mergedCommit);
    const revertRequest =
      integratedRevert === null
        ? null
        : await this.findOrOpenRevertRequest(request, generatedRevert);
    return { generatedRevert, integratedRevert, closedRequest, revertRequest, isFinished };
  }

  /**
   * Closes this adoption's PR while it is open.
   *
   * @param state - this adoption's PRs.
   * @returns the PR as closed; `null` when none is open.
   */
  private async closeAdoptionRequest(
    state: IAdoptionRollbackState,
  ): Promise<IReviewRequest | null> {
    const openProposal = state.proposals.find(
      (proposal) => proposal.state === ReviewRequestState.open,
    );
    return openProposal === undefined
      ? null
      : this.parts.reviewRequestHost.closeReviewRequest(openProposal.id);
  }

  /**
   * Deletes the remote `stainlex/adopt` while it is at N1, on the path before the merge only; one a
   * reviewer moved, or already gone, is left as it is.
   *
   * @param request - the clone, the remote and N1.
   * @param isFinished - whether the rollback had already finished: nothing is deleted then.
   * @param mergedCommit - the merged adoption, or `null` before the merge: only then is it deleted.
   */
  private async deleteReviewBranch(
    request: IAdoptionRollbackRequest,
    isFinished: boolean,
    mergedCommit: string | null,
  ): Promise<void> {
    const { adoptedIntegrated } = request.integration;
    if (!isFinished && mergedCommit === null && adoptedIntegrated !== null) {
      await this.parts.gitBranchService.deleteRemoteBranchAtTip(
        request.repositoryPath,
        request.remote,
        { branch: adoptionReviewBranch, tip: adoptedIntegrated },
      );
    }
  }

  /**
   * Finds this adoption's revert of N1 on the revert branch, remote first, or commits it.
   *
   * @param request - the clone and the integrated branch.
   * @param state - the remote integrated tip and revert branch.
   * @param adoptedIntegrated - N1.
   * @returns the revert commit; the local revert branch points at it.
   * @throws AdoptionRevertBranchTakenException when the branch holds anything else.
   */
  private async prepareIntegratedRevert(
    request: IAdoptionRollbackRequest,
    state: IAdoptionRollbackState,
    adoptedIntegrated: string,
  ): Promise<string> {
    const { repositoryPath } = request;
    const { gitBranchService } = this.parts;
    const localRef = `refs/heads/${adoptionRevertBranch}`;
    const localRevert = await gitBranchService.findTip(repositoryPath, localRef);
    const existing = state.remoteRevertBranch ?? localRevert;
    if (existing === null) {
      return this.commitIntegratedRevert(request, state.remoteIntegrated, adoptedIntegrated);
    }
    const parent = await this.states.readRevertParent(request, existing, adoptedIntegrated);
    const isOwn =
      parent !== null &&
      (await gitBranchService.isAncestor(repositoryPath, parent, state.remoteIntegrated));
    if (!isOwn) {
      throw new AdoptionRevertBranchTakenException(adoptionRevertBranch, existing);
    }
    if (
      localRevert !== null &&
      !(await gitBranchService.isAncestor(repositoryPath, localRevert, existing))
    ) {
      throw new AdoptionRevertBranchTakenException(localRef, localRevert);
    }
    await this.moveLocalBranch(request, adoptionRevertBranch, localRevert, existing);
    return existing;
  }

  /**
   * Creates the revert branch at the integrated tip and commits N1's revert on it. Whenever no
   * revert is committed, the branch is deleted again, so no later run reads it as foreign.
   *
   * @param request - the clone and the integrated branch.
   * @param remoteIntegrated - the remote integrated tip.
   * @param adoptedIntegrated - N1.
   * @returns the revert commit.
   * @throws AdoptionRevertConflictException when the revert conflicts.
   * @throws AdoptionAlreadyRevertedException when N1's change is already gone from the branch.
   * @throws GitCommandFailedException when the revert fails otherwise. That error is kept even if
   *   the branch's cleanup fails too: the cleanup failure becomes its `cause` (when it has none).
   */
  private async commitIntegratedRevert(
    request: IAdoptionRollbackRequest,
    remoteIntegrated: string,
    adoptedIntegrated: string,
  ): Promise<string> {
    const { repositoryPath } = request;
    const { gitBranchService, gitRepositoryService } = this.parts;
    const branch = adoptionRevertBranch;
    await gitBranchService.updateBranches(repositoryPath, [
      { branch, expectedTip: null, target: remoteIntegrated },
    ]);
    const deleteBranch = (): Promise<void> =>
      gitBranchService.updateBranches(repositoryPath, [
        { branch, expectedTip: remoteIntegrated, target: null },
      ]);
    let outcome: IRevertOutcome;
    try {
      outcome = await gitRepositoryService.revertCommit(
        repositoryPath,
        branch,
        adoptedIntegrated,
        this.buildRevertMessage(adoptedIntegrated),
      );
    } catch (failure) {
      await deleteBranch().catch((cleanupFailure: unknown) => {
        if (failure instanceof Error && failure.cause === undefined) {
          failure.cause = cleanupFailure;
        }
      });
      throw failure;
    }
    if (outcome.commit === null) {
      await deleteBranch();
      throw outcome.status === RevertStatus.nothingToRevert
        ? new AdoptionAlreadyRevertedException(adoptedIntegrated, request.integratedBranch)
        : new AdoptionRevertConflictException(adoptedIntegrated, request.integratedBranch);
    }
    return outcome.commit;
  }

  /**
   * Commits G0's tree over G1.
   *
   * @param request - the clone and step 5's commits.
   * @returns the revert commit; no branch moves.
   */
  private commitGeneratedRevert(request: IAdoptionRollbackRequest): Promise<string> {
    const { baseGenerated, adoptedGenerated } = request.integration;
    return this.parts.gitBranchService.commitSnapshot(
      request.repositoryPath,
      baseGenerated,
      adoptedGenerated,
      this.buildRevertMessage(adoptedGenerated),
    );
  }

  /**
   * Moves or creates a local branch, compare-and-swapped; does nothing when it is already there.
   *
   * @param request - the clone.
   * @param branch - the branch, by name.
   * @param expectedTip - where it was read, or `null` when it is created.
   * @param target - where it goes.
   */
  private async moveLocalBranch(
    request: IAdoptionRollbackRequest,
    branch: string,
    expectedTip: string | null,
    target: string,
  ): Promise<void> {
    if (expectedTip !== target) {
      await this.parts.gitBranchService.updateBranches(request.repositoryPath, [
        { branch, expectedTip, target },
      ]);
    }
  }

  /**
   * Pushes what the remote lacks, both branches in one atomic fast-forward push.
   *
   * @param request - the clone and the remote.
   * @param state - where the remote's branches are.
   * @param generatedRevert - the revert on `generated`.
   * @param integratedRevert - the revert on the revert branch, or `null` before the merge.
   */
  private async pushReverts(
    request: IAdoptionRollbackRequest,
    state: IAdoptionRollbackState,
    generatedRevert: string,
    integratedRevert: string | null,
  ): Promise<void> {
    const branches = [
      state.remoteGenerated === generatedRevert ? null : generatedBranch,
      integratedRevert === null || state.remoteRevertBranch === integratedRevert
        ? null
        : adoptionRevertBranch,
    ].filter((branch) => branch !== null);
    await this.parts.gitRepositoryService.pushFastForward(
      request.repositoryPath,
      request.remote,
      branches,
      { isAtomic: true },
    );
  }

  /**
   * Finds the open revert PR, or opens it.
   *
   * @param request - the integrated branch and N1.
   * @param generatedRevert - the revert commit now on `generated`, named in the body.
   * @returns the PR as the forge holds it.
   */
  private async findOrOpenRevertRequest(
    request: IAdoptionRollbackRequest,
    generatedRevert: string,
  ): Promise<IReviewRequest> {
    const { integratedBranch, integration } = request;
    const { reviewRequestHost } = this.parts;
    const existing = await reviewRequestHost.findReviewRequest(
      adoptionRevertBranch,
      integratedBranch,
    );
    return (
      existing ??
      reviewRequestHost.openReviewRequest({
        head: adoptionRevertBranch,
        base: integratedBranch,
        title: adoptionRevertSubject,
        body:
          `Reverts the stainlex adoption commit ${integration.adoptedIntegrated ?? ''} on ` +
          `'${integratedBranch}'; commits made after it are kept. '${generatedBranch}' already ` +
          `carries ${generatedRevert}, which restores the last Stainless tree ` +
          `(${integration.baseGenerated}) as a fast-forward.`,
      })
    );
  }

  /**
   * Writes a rollback commit's message: §C's subject and the trailer naming what it reverts.
   *
   * @param revertedCommit - G1 or N1.
   * @returns the message.
   */
  private buildRevertMessage(revertedCommit: string): IGitCommitMessage {
    return {
      text: adoptionRevertSubject,
      trailers: [{ key: adoptionRevertTrailerKey, value: revertedCommit }],
    };
  }
}
