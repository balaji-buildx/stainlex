import { generatedBranch, ReviewRequestState } from '@stainlex/repo';

import {
  adoptionReviewBranch,
  adoptionRevertBranch,
  adoptionRevertTrailerKey,
} from '../constants/adoption-rollback.constant.js';
import { AdoptionGeneratedMovedException } from '../exceptions/adoption-generated-moved.exception.js';
import type { IAdoptionRollbackParts } from '../interfaces/i-adoption-rollback-parts.js';
import type { IAdoptionRollbackRequest } from '../interfaces/i-adoption-rollback-request.js';
import type { IAdoptionRollbackState } from '../interfaces/i-adoption-rollback-state.js';

/**
 * Reads what `--push` and any earlier rollback run left, for `AdoptionRollbackService`: the
 * remote's branches and this adoption's PRs, and whether a commit is the rollback's own revert.
 * It writes nothing.
 *
 * @remarks
 * - A rollback commit is recognised by the trailer `Stainlex-Adoption-Revert: <reverted commit>`
 *   and a single parent; a revert on `generated` must also have G1 as that parent and exactly
 *   G0's tree.
 * - The remote revert branch is read live with `ls-remote`, because `fetch` does not prune and a
 *   tracking ref outlives a branch the remote deleted. The shared `fetch` is left as it is.
 */
export class AdoptionRollbackStateService {
  /**
   * @param parts - git and the forge; the workspace service is not used here.
   */
  constructor(private readonly parts: IAdoptionRollbackParts) {}

  /**
   * Fetches, then reads the remote `generated`, integrated tip and revert branch, and this
   * adoption's PRs.
   *
   * @param request - the clone, the remote, the integrated branch and N1.
   * @returns what the rollback starts from.
   */
  async readRemoteState(request: IAdoptionRollbackRequest): Promise<IAdoptionRollbackState> {
    const { repositoryPath, remote, integratedBranch, integration } = request;
    const { gitRepositoryService, gitBranchService, reviewRequestHost } = this.parts;
    await gitRepositoryService.fetch(repositoryPath, remote);
    const remoteRef = (branch: string): string => `refs/remotes/${remote}/${branch}`;
    const [remoteGenerated, remoteIntegrated, remoteRevertBranch, requests] = await Promise.all([
      gitRepositoryService.resolveRevision(repositoryPath, remoteRef(generatedBranch)),
      gitRepositoryService.resolveRevision(repositoryPath, remoteRef(integratedBranch)),
      // Read live: a tracking ref outlives a branch the remote deleted, and fetch does not prune.
      gitBranchService.readRemoteTip(repositoryPath, remote, adoptionRevertBranch),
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
  async findRemoteGeneratedRevert(
    request: IAdoptionRollbackRequest,
    remoteGenerated: string,
  ): Promise<string | null> {
    const { adoptedGenerated } = request.integration;
    if (remoteGenerated === adoptedGenerated) {
      return null;
    }
    if (!(await this.isGeneratedRevert(request, remoteGenerated))) {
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
  async findLocalGeneratedRevert(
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
    if (remoteRevert !== null || !(await this.isGeneratedRevert(request, localGenerated))) {
      const ref = `refs/heads/${generatedBranch}`;
      throw new AdoptionGeneratedMovedException(ref, localGenerated, adoptedGenerated);
    }
    return localGenerated;
  }

  /**
   * Tells whether a commit is this rollback's revert of G1: the trailer naming G1, G1 as its only
   * parent, and exactly G0's tree, so a reused revert is checked, not only trusted.
   *
   * @param request - the clone, G0 and G1.
   * @param commit - the commit to read.
   * @returns whether it is.
   */
  async isGeneratedRevert(request: IAdoptionRollbackRequest, commit: string): Promise<boolean> {
    const { repositoryPath, integration } = request;
    const { adoptedGenerated, baseGenerated } = integration;
    const parent = await this.readRevertParent(request, commit, adoptedGenerated);
    if (parent !== adoptedGenerated) {
      return false;
    }
    const treeDifferences = await this.parts.gitRepositoryService.fingerprintHunks(
      repositoryPath,
      baseGenerated,
      commit,
      [],
    );
    return treeDifferences.length === 0;
  }

  /**
   * Tells whether N1's revert has already landed on the integrated branch, so the rollback has
   * finished there: a commit the integrated tip reaches carries the trailer naming N1 (a merge,
   * squash or rebase that kept the trailer), or a revert PR into it merged whose head is this
   * adoption's revert (or unknown).
   *
   * @param request - the clone, the integrated branch and N1.
   * @param state - the remote integrated tip.
   * @returns whether it has; `false` when there is no N1.
   */
  async isIntegratedReverted(
    request: IAdoptionRollbackRequest,
    state: IAdoptionRollbackState,
  ): Promise<boolean> {
    const { repositoryPath, integratedBranch, integration } = request;
    const { adoptedIntegrated } = integration;
    if (adoptedIntegrated === null) {
      return false;
    }
    const [revertRequests, revertedCommits] = await Promise.all([
      this.parts.reviewRequestHost.listReviewRequests(adoptionRevertBranch),
      this.parts.gitBranchService.listTrailerValues(
        repositoryPath,
        state.remoteIntegrated,
        adoptionRevertTrailerKey,
      ),
    ]);
    if (revertedCommits.some((reverted) => reverted.value === adoptedIntegrated)) {
      return true;
    }
    const merged = revertRequests.filter(
      (revert) => revert.base === integratedBranch && revert.state === ReviewRequestState.merged,
    );
    const isOwn = await Promise.all(
      merged.map((revert) => this.isOwnRevertHead(request, revert.headCommit, adoptedIntegrated)),
    );
    return isOwn.includes(true);
  }

  /**
   * Tells whether a merged revert PR's head is this adoption's revert of N1, so a PR left by an
   * earlier adopt-and-rollback cycle is never read as this one finishing.
   *
   * @param request - the clone.
   * @param headCommit - the PR's head commit, or `null` from a host that cannot say.
   * @param adoptedIntegrated - N1.
   * @returns `true` for a `null` head; else whether the clone has the commit and it is a rollback
   *   commit naming N1.
   */
  private async isOwnRevertHead(
    request: IAdoptionRollbackRequest,
    headCommit: string | null,
    adoptedIntegrated: string,
  ): Promise<boolean> {
    if (headCommit === null) {
      return true;
    }
    const known = await this.parts.gitBranchService.findTip(request.repositoryPath, headCommit);
    return (
      known !== null && (await this.readRevertParent(request, known, adoptedIntegrated)) !== null
    );
  }

  /**
   * Reads a commit's only parent when it is a rollback commit reverting the given commit.
   *
   * @param request - the clone.
   * @param commit - the commit to read.
   * @param revertedCommit - the commit its trailer must name: G1 or N1.
   * @returns its parent when it has one parent and the trailer; else `null`.
   */
  async readRevertParent(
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
  async findMergedAdoption(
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
}
