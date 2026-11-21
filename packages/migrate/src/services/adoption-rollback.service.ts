import {
  generatedBranch,
  type IGitCommitMessage,
  type IReviewRequest,
  ReviewRequestState,
} from '@stainlex/repo';

import {
  adoptionReviewBranch,
  adoptionRevertBranch,
  adoptionRevertSubject,
  adoptionRevertTrailerKey,
} from '../constants/adoption-rollback.constant.js';
import { AdoptionGeneratedMovedException } from '../exceptions/adoption-generated-moved.exception.js';
import { AdoptionRevertBranchTakenException } from '../exceptions/adoption-revert-branch-taken.exception.js';
import { AdoptionRevertConflictException } from '../exceptions/adoption-revert-conflict.exception.js';
import type { IAdoptionRollback } from '../interfaces/i-adoption-rollback.js';
import type { IAdoptionRollbackParts } from '../interfaces/i-adoption-rollback-parts.js';
import type { IAdoptionRollbackRequest } from '../interfaces/i-adoption-rollback-request.js';
import type { IAdoptionRollbackState } from '../interfaces/i-adoption-rollback-state.js';
import type { IAdoptionWorkspace } from '../interfaces/i-adoption-workspace.js';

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
 * - **After the merge:** the same revert commit on `generated`, plus a revert PR on the integrated
 *   branch: N1's change undone on top of the integrated tip, so commits made after the merge stay
 *   (P5), whether the PR was merged, squashed or rebased. The merge is told by N1 being reachable
 *   from the integrated tip, or by an adoption PR whose head is N1 being merged. A PR with another
 *   head (an earlier adoption's) is ignored. A host that knows no head commit and no merged state
 *   (`LocalGitHost`) reads a squash merge as not merged: `generated` is still reverted, but no
 *   revert PR is proposed (UNCONFIRMED).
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
  /**
   * @param parts - the workspace service, git, and the forge's review requests.
   */
  constructor(private readonly parts: IAdoptionRollbackParts) {}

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
   * @returns the revert commits and the closed or proposed PR.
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
    const state = await this.readRemoteState(request);
    const remoteRevert = await this.findRemoteGeneratedRevert(request, state.remoteGenerated);
    const localGenerated = await this.parts.gitBranchService.findTip(
      request.repositoryPath,
      `refs/heads/${generatedBranch}`,
    );
    const localRevert = await this.findLocalGeneratedRevert(request, localGenerated, remoteRevert);
    const mergedCommit = await this.findMergedAdoption(request, state);
    const closedRequest = mergedCommit === null ? await this.closeAdoptionRequest(state) : null;
    const integratedRevert =
      mergedCommit === null
        ? null
        : await this.prepareIntegratedRevert(request, state, mergedCommit);
    const generatedRevert =
      remoteRevert ?? localRevert ?? (await this.commitGeneratedRevert(request));
    await this.moveLocalBranch(request, generatedBranch, localGenerated, generatedRevert);
    await this.pushReverts(request, state, generatedRevert, integratedRevert);
    const revertRequest =
      integratedRevert === null
        ? null
        : await this.findOrOpenRevertRequest(request, generatedRevert);
    return { generatedRevert, integratedRevert, closedRequest, revertRequest };
  }

  /**
   * Fetches, then reads the remote `generated`, integrated tip and revert branch, and this
   * adoption's PRs.
   *
   * @param request - the clone, the remote, the integrated branch and N1.
   * @returns what the rollback starts from.
   */
  private async readRemoteState(
    request: IAdoptionRollbackRequest,
  ): Promise<IAdoptionRollbackState> {
    const { repositoryPath, remote, integratedBranch, integration } = request;
    const { gitRepositoryService, gitBranchService, reviewRequestHost } = this.parts;
    await gitRepositoryService.fetch(repositoryPath, remote);
    const remoteRef = (branch: string): string => `refs/remotes/${remote}/${branch}`;
    const [remoteGenerated, remoteIntegrated, remoteRevertBranch, requests] = await Promise.all([
      gitRepositoryService.resolveRevision(repositoryPath, remoteRef(generatedBranch)),
      gitRepositoryService.resolveRevision(repositoryPath, remoteRef(integratedBranch)),
      gitBranchService.findTip(repositoryPath, remoteRef(adoptionRevertBranch)),
      reviewRequestHost.listReviewRequests(adoptionReviewBranch),
    ]);
    const proposals = requests.filter(
      (proposal) =>
        proposal.base === integratedBranch &&
        (proposal.headCommit === null || proposal.headCommit === integration.adoptedIntegrated),
    );
    return { remoteGenerated, remoteIntegrated, remoteRevertBranch, proposals };
  }

  /**
   * Reads what the remote `generated` holds: G1, or this rollback's own revert of it.
   *
   * @param request - the remote and G1.
   * @param remoteGenerated - the remote `generated`.
   * @returns the revert when an earlier run pushed it; `null` at G1.
   * @throws AdoptionGeneratedMovedException when it is anything else.
   */
  private async findRemoteGeneratedRevert(
    request: IAdoptionRollbackRequest,
    remoteGenerated: string,
  ): Promise<string | null> {
    const { adoptedGenerated } = request.integration;
    if (remoteGenerated === adoptedGenerated) {
      return null;
    }
    const parent = await this.readRevertParent(request, remoteGenerated, adoptedGenerated);
    if (parent !== adoptedGenerated) {
      const ref = `${request.remote}/${generatedBranch}`;
      throw new AdoptionGeneratedMovedException(ref, remoteGenerated, adoptedGenerated);
    }
    return remoteGenerated;
  }

  /**
   * Checks the local `generated`: behind the remote's state, or this rollback's own unpushed
   * revert of G1, so no other local commit is dropped.
   *
   * @param request - the clone and G1.
   * @param localGenerated - its tip, or `null` when the clone has none.
   * @param remoteRevert - the revert the remote already holds, or `null`.
   * @returns the local revert to reuse; `null` when the local branch is behind (or absent).
   * @throws AdoptionGeneratedMovedException when it holds anything else.
   */
  private async findLocalGeneratedRevert(
    request: IAdoptionRollbackRequest,
    localGenerated: string | null,
    remoteRevert: string | null,
  ): Promise<string | null> {
    const { repositoryPath, integration } = request;
    const { adoptedGenerated } = integration;
    if (
      localGenerated === null ||
      (await this.parts.gitBranchService.isAncestor(
        repositoryPath,
        localGenerated,
        remoteRevert ?? adoptedGenerated,
      ))
    ) {
      return null;
    }
    const parent = await this.readRevertParent(request, localGenerated, adoptedGenerated);
    if (remoteRevert !== null || parent !== adoptedGenerated) {
      const ref = `refs/heads/${generatedBranch}`;
      throw new AdoptionGeneratedMovedException(ref, localGenerated, adoptedGenerated);
    }
    return localGenerated;
  }

  /**
   * Reads a commit's only parent when it is a rollback commit reverting the given commit.
   *
   * @param request - the clone.
   * @param commit - the commit to read.
   * @param revertedCommit - the commit its trailer must name: G1 or N1.
   * @returns its parent when it has one parent and the trailer; else `null`.
   */
  private async readRevertParent(
    request: IAdoptionRollbackRequest,
    commit: string,
    revertedCommit: string,
  ): Promise<string | null> {
    const { repositoryPath } = request;
    const { gitRepositoryService, gitBranchService } = this.parts;
    const [trailers, secondParent] = await Promise.all([
      gitRepositoryService.history.readTrailers(repositoryPath, commit),
      gitBranchService.findTip(repositoryPath, `${commit}^2`),
    ]);
    const isMarked = trailers.some(
      (trailer) => trailer.key === adoptionRevertTrailerKey && trailer.value === revertedCommit,
    );
    return isMarked && secondParent === null
      ? gitBranchService.findTip(repositoryPath, `${commit}^`)
      : null;
  }

  /**
   * Tells whether N1 reached the integrated branch.
   *
   * @param request - holds N1.
   * @param state - the remote integrated tip, the revert branch and this adoption's PRs.
   * @returns N1 when it is reachable from the tip, an adoption PR at N1 merged, or the revert
   *   branch already exists (an earlier run took this path); else `null`.
   */
  private async findMergedAdoption(
    request: IAdoptionRollbackRequest,
    state: IAdoptionRollbackState,
  ): Promise<string | null> {
    const { adoptedIntegrated } = request.integration;
    if (adoptedIntegrated === null) {
      return null;
    }
    const isMerged =
      state.remoteRevertBranch !== null ||
      state.proposals.some((proposal) => proposal.state === ReviewRequestState.merged) ||
      (await this.parts.gitBranchService.isAncestor(
        request.repositoryPath,
        adoptedIntegrated,
        state.remoteIntegrated,
      ));
    return isMerged ? adoptedIntegrated : null;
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
    const parent = await this.readRevertParent(request, existing, adoptedIntegrated);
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
   * Creates the revert branch at the integrated tip and commits N1's revert on it; on a conflict,
   * deletes the branch again and refuses.
   *
   * @param request - the clone and the integrated branch.
   * @param remoteIntegrated - the remote integrated tip.
   * @param adoptedIntegrated - N1.
   * @returns the revert commit.
   * @throws AdoptionRevertConflictException when the revert conflicts.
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
    const reverted = await gitRepositoryService.revertCommit(
      repositoryPath,
      branch,
      adoptedIntegrated,
      this.buildRevertMessage(adoptedIntegrated),
    );
    if (reverted === null) {
      await gitBranchService.updateBranches(repositoryPath, [
        { branch, expectedTip: remoteIntegrated, target: null },
      ]);
      throw new AdoptionRevertConflictException(adoptedIntegrated, request.integratedBranch);
    }
    return reverted;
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
