import { generatedBranch, type IReviewRequest, ReviewRequestState } from '@stainlex/repo';

import {
  adoptionReviewBranch,
  adoptionRevertBranch,
  adoptionRevertSubject,
} from '../constants/adoption-rollback.constant.js';
import { AdoptionGeneratedMovedException } from '../exceptions/adoption-generated-moved.exception.js';
import { AdoptionRevertConflictException } from '../exceptions/adoption-revert-conflict.exception.js';
import type { IAdoptionRollback } from '../interfaces/i-adoption-rollback.js';
import type { IAdoptionRollbackParts } from '../interfaces/i-adoption-rollback-parts.js';
import type { IAdoptionRollbackRequest } from '../interfaces/i-adoption-rollback-request.js';
import type { IAdoptionWorkspace } from '../interfaces/i-adoption-workspace.js';

/**
 * Undoes an adoption by the three paths of M7 design appendix §C, each of which leaves G0's tree
 * on `generated`, and none of which force-pushes.
 *
 * @remarks
 * - **Before `--push`:** the scratch clone is deleted. Nothing else changed: the user's repository
 *   and its remote still hold G0 and N0.
 * - **After `--push`, before the PR to the integrated branch merges:** a revert commit (tree G0,
 *   only parent G1, `chore(internal): revert stainlex adoption`) is pushed onto `generated` as a
 *   fast-forward, and the open adoption PR (`stainlex/adopt`) is closed.
 * - **After the merge:** the same revert commit on `generated`, plus a revert PR on the integrated
 *   branch: N1's change undone on top of the integrated tip, so commits made after the merge stay
 *   (P5), whether the PR was merged, squashed or rebased. The merge is told by N1 being reachable
 *   from the integrated tip, or by the adoption PR's merged state.
 * - Every commit is made locally first, and every push is fast-forward only
 *   (`GitRepositoryService.pushFastForward`): there is never a `--force`, `--force-with-lease` or
 *   `+` refspec. Both commits are `chore`, so release state is untouched.
 * - The revert branch's name and the revert PR's wording are stainlex's own (UNCONFIRMED). An
 *   adoption whose D went through the conflict review has no N1 to revert: only `generated` is
 *   reverted then, and the review's own PRs are the user's to close.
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
   * Rolls back after `--push`: reverts `generated` to G0's tree by a fast-forward, then closes the
   * adoption PR, or, once it merged, proposes a revert of N1 on the integrated branch.
   *
   * @param request - the clone with the remote, the integrated branch and step 5's commits.
   * @returns the revert commits and the closed or opened PR.
   * @throws AdoptionGeneratedMovedException when `generated`, on the remote or locally, is past G1;
   *   nothing is committed or pushed.
   * @throws AdoptionRevertConflictException when N1's revert conflicts with the integrated tip;
   *   nothing is pushed.
   * @throws PushRejectedException when the remote keeps refusing the fast-forward.
   * @throws GitCommandFailedException when git cannot run, or the revert branch already exists.
   */
  async revertPushed(request: IAdoptionRollbackRequest): Promise<IAdoptionRollback> {
    const { repositoryPath, remote, integratedBranch } = request;
    const { gitRepositoryService, reviewRequestHost } = this.parts;
    await gitRepositoryService.fetch(repositoryPath, remote);
    const [remoteGenerated, remoteIntegrated, adoptionRequests] = await Promise.all([
      gitRepositoryService.resolveRevision(
        repositoryPath,
        `refs/remotes/${remote}/${generatedBranch}`,
      ),
      gitRepositoryService.resolveRevision(
        repositoryPath,
        `refs/remotes/${remote}/${integratedBranch}`,
      ),
      reviewRequestHost.listReviewRequests(adoptionReviewBranch),
    ]);
    this.assertAtAdoption(`${remote}/${generatedBranch}`, remoteGenerated, request);
    const localGenerated = await this.readLocalGenerated(request);
    const proposals = adoptionRequests.filter((proposal) => proposal.base === integratedBranch);
    const mergedCommit = await this.findMergedAdoption(request, remoteIntegrated, proposals);
    const integratedRevert =
      mergedCommit === null
        ? null
        : await this.commitIntegratedRevert(request, remoteIntegrated, mergedCommit);
    const generatedRevert = await this.commitGeneratedRevert(request, localGenerated);
    // Both branches go in one push, after every commit is made, so a refusal comes before any push.
    await gitRepositoryService.pushFastForward(repositoryPath, remote, [
      generatedBranch,
      ...(integratedRevert === null ? [] : [adoptionRevertBranch]),
    ]);
    const openProposal = proposals.find((proposal) => proposal.state === ReviewRequestState.open);
    const closedRequest =
      mergedCommit === null && openProposal !== undefined
        ? await reviewRequestHost.closeReviewRequest(openProposal.id)
        : null;
    const revertRequest =
      integratedRevert === null ? null : await this.openRevertRequest(request, generatedRevert);
    return { generatedRevert, integratedRevert, closedRequest, revertRequest };
  }

  /**
   * Refuses a `generated` that is not at G1.
   *
   * @param ref - the ref read, for the message.
   * @param tip - where it points.
   * @param request - holds G1.
   * @throws AdoptionGeneratedMovedException when it is elsewhere.
   */
  private assertAtAdoption(ref: string, tip: string, request: IAdoptionRollbackRequest): void {
    const { adoptedGenerated } = request.integration;
    if (tip !== adoptedGenerated) {
      throw new AdoptionGeneratedMovedException(ref, tip, adoptedGenerated);
    }
  }

  /**
   * Tells whether N1 reached the integrated branch.
   *
   * @param request - holds N1.
   * @param remoteIntegrated - the remote integrated tip, just fetched.
   * @param proposals - the adoption PRs into the integrated branch, in every state.
   * @returns N1 when it is reachable from the tip or an adoption PR merged; else `null`.
   */
  private async findMergedAdoption(
    request: IAdoptionRollbackRequest,
    remoteIntegrated: string,
    proposals: readonly IReviewRequest[],
  ): Promise<string | null> {
    const { adoptedIntegrated } = request.integration;
    if (adoptedIntegrated === null) {
      return null;
    }
    const isMerged =
      proposals.some((proposal) => proposal.state === ReviewRequestState.merged) ||
      (await this.parts.gitBranchService.isAncestor(
        request.repositoryPath,
        adoptedIntegrated,
        remoteIntegrated,
      ));
    return isMerged ? adoptedIntegrated : null;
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
      {
        text: adoptionRevertSubject,
        trailers: [],
      },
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
   * Reads the local `generated`, refusing one that holds commits beyond G1, so none is dropped.
   * It runs before anything is committed.
   *
   * @param request - the clone and G1.
   * @returns its tip, G1 or behind it; `null` when the clone has no local `generated`.
   * @throws AdoptionGeneratedMovedException when it is neither G1 nor behind it.
   */
  private async readLocalGenerated(request: IAdoptionRollbackRequest): Promise<string | null> {
    const { repositoryPath, integration } = request;
    const { gitBranchService } = this.parts;
    const ref = `refs/heads/${generatedBranch}`;
    const localTip = await gitBranchService.findTip(repositoryPath, ref);
    if (localTip === null) {
      return null;
    }
    const { adoptedGenerated } = integration;
    if (!(await gitBranchService.isAncestor(repositoryPath, localTip, adoptedGenerated))) {
      throw new AdoptionGeneratedMovedException(ref, localTip, adoptedGenerated);
    }
    return localTip;
  }

  /**
   * Commits G0's tree over G1 and points the local `generated` at it, compare-and-swapped.
   *
   * @param request - the clone and step 5's commits.
   * @param localGenerated - where the local `generated` was read, or `null` when it is created.
   * @returns the revert commit.
   */
  private async commitGeneratedRevert(
    request: IAdoptionRollbackRequest,
    localGenerated: string | null,
  ): Promise<string> {
    const { repositoryPath, integration } = request;
    const { gitBranchService } = this.parts;
    const generatedRevert = await gitBranchService.commitSnapshot(
      repositoryPath,
      integration.baseGenerated,
      integration.adoptedGenerated,
      { text: adoptionRevertSubject, trailers: [] },
    );
    await gitBranchService.updateBranches(repositoryPath, [
      { branch: generatedBranch, expectedTip: localGenerated, target: generatedRevert },
    ]);
    return generatedRevert;
  }

  /**
   * Opens the revert PR from the revert branch into the integrated branch.
   *
   * @param request - the integrated branch and N1.
   * @param generatedRevert - the revert commit now on `generated`, named in the body.
   * @returns the PR as the forge holds it.
   */
  private openRevertRequest(
    request: IAdoptionRollbackRequest,
    generatedRevert: string,
  ): Promise<IReviewRequest> {
    const { integratedBranch, integration } = request;
    return this.parts.reviewRequestHost.openReviewRequest({
      head: adoptionRevertBranch,
      base: integratedBranch,
      title: adoptionRevertSubject,
      body:
        `Reverts the stainlex adoption commit ${integration.adoptedIntegrated ?? ''} on ` +
        `'${integratedBranch}'; commits made after it are kept. '${generatedBranch}' already ` +
        `carries ${generatedRevert}, which restores the last Stainless tree ` +
        `(${integration.baseGenerated}) as a fast-forward.`,
    });
  }
}
