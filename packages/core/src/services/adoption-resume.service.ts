import { rm } from 'node:fs/promises';

import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type {
  IAdoptionIntegration,
  IAdoptionLayout,
  IAdoptionRecord,
  IAdoptionRollback,
  IAdoptionWorkspace,
} from '@stainlex/migrate';
import { generatedBranch, integratedConflictBranch, productionRemote } from '@stainlex/repo';

import {
  reviewedIntegrationRef,
  rollbackCloneSuffix,
} from '../constants/adoption-resume.constant.js';
import type { IAdoptOutcome } from '../interfaces/i-adopt-outcome.js';
import type { IAdoptRecordedRequest } from '../interfaces/i-adopt-recorded-request.js';
import type { IAdoptionResumeParts } from '../interfaces/i-adoption-resume-parts.js';
import type { IVerifiedAdoption } from '../interfaces/i-verified-adoption.js';

/**
 * Runs `stainlex adopt --resume` and `adopt --rollback` (F46, M7 appendix §C, task 628-W) on the
 * adoption an earlier run recorded in its scratch clone.
 *
 * @remarks
 * - **Resume.** It reuses the clone and the recorded G0, G1, N0 and N1, so nothing is committed
 *   again and a push the forge failed after the branches landed finishes on the same commits
 *   (task 626 note, item 5). When D went to the adoption conflict review and that review merged,
 *   the reviewed tip of `integrated--merge-conflict` on the remote is fetched into the clone and
 *   becomes N1: the integrated branch moves to it, compare-and-swapped from N0, and step 6 runs
 *   with the review's conflicting paths as the resolved paths (task 623 note). With `--push` it
 *   then pushes and opens the adoption PR, or, while the review is not yet open, opens it.
 * - **Rollback.** With nothing pushed (the remote's `generated` still at G0, or absent, or no
 *   `origin`) it deletes the scratch clone. Otherwise it runs `revertPushed` in a fresh clone of
 *   the push target, with `origin` configured (task 626 note), then deletes both clones. A re-run
 *   after the clone could not be deleted runs `revertPushed` again, which recognises its own
 *   reverts and adds none (task 623 note, fix round 1).
 * - Neither flag reads the repository again beyond its `origin` URLs, nor builds anything.
 *   Stainlex's own flags and order, UNCONFIRMED.
 */
export class AdoptionResumeService {
  /**
   * @param parts - the migrate module, the collector factory, git, the forge factory and steps
   *   4 to 9.
   */
  constructor(private readonly parts: IAdoptionResumeParts) {}

  /**
   * Resumes a recorded adoption.
   *
   * @param request - the adopted repository, where stainlex was run and `--push`.
   * @returns the outcome; a deliberate failure of the push is on `pushFailure`.
   * @throws AdoptionRecordMissingException when there is no scratch clone or no record in it.
   * @throws GitCommandFailedException when git cannot read the clone or the remote.
   */
  async resume(request: IAdoptRecordedRequest): Promise<IAdoptOutcome> {
    const { migrateModule } = this.parts;
    const [workspace, record] = await migrateModule.adoptionWorkspaceService.reopenScratchClone(
      request.repositoryPath,
      request.startDirectory,
    );
    const collector = this.parts.diagnosticsModule.createCollector();
    const layoutRun = await migrateModule.adoptionLayoutService.detect({
      repositoryPath: workspace.clonePath,
      collector,
    });
    const { layout } = layoutRun;
    const reviewed =
      layout === null ? null : await this.adoptReviewedTip(workspace, record, layout, collector);
    return this.parts.adoptionStepsService.conclude({
      workspace,
      layout,
      run: layoutRun,
      collector,
      suppressionRules: [],
      drift: null,
      integration: reviewed?.record.integration ?? record.integration,
      invariant: reviewed?.invariant ?? null,
      record: reviewed?.record ?? record,
      isPushing: request.isPushing,
    });
  }

  /**
   * Rolls back a recorded adoption.
   *
   * @param request - the adopted repository and where stainlex was run.
   * @returns the outcome, its report holding the findings alone, with the rollback's commits and
   *   PRs; `rollback` is `null` when only the clone was deleted.
   * @throws AdoptionRecordMissingException when there is no scratch clone or no record in it.
   * @throws AdoptionPushRemoteMissingException when the repository has no `origin`.
   * @throws AdoptionGeneratedMovedException, AdoptionRevertBranchTakenException,
   *   AdoptionRevertConflictException, PushRejectedException or ForgeRequestFailedException from
   *   `revertPushed`; the fresh clone is deleted, the scratch clone kept, and a re-run resumes.
   */
  async rollBack(request: IAdoptRecordedRequest): Promise<IAdoptOutcome> {
    const { migrateModule, gitBranchService } = this.parts;
    const [workspace, record] = await migrateModule.adoptionWorkspaceService.reopenScratchClone(
      request.repositoryPath,
      request.startDirectory,
    );
    const pushTarget = await gitBranchService.readPushTarget(
      workspace.sourcePath,
      productionRemote,
    );
    const remoteGenerated =
      pushTarget === null
        ? null
        : await gitBranchService.readRemoteTip(workspace.clonePath, pushTarget, generatedBranch);
    const rollback =
      pushTarget === null ||
      remoteGenerated === null ||
      remoteGenerated === record.integration.baseGenerated
        ? null
        : await this.revertPushed(workspace, record, pushTarget);
    const outcome = await this.parts.adoptionStepsService.concludeRefused(
      workspace,
      { layout: null, preconditions: null, inputPinning: null, regeneration: null },
      this.parts.diagnosticsModule.createCollector(),
    );
    const { adoptionRollbackService } = migrateModule.createAdoptionForgeSteps(
      this.parts.createForgeHost(record.forgeRepository),
    );
    await adoptionRollbackService.discardWorkspace(workspace);
    return { ...outcome, rollback };
  }

  /**
   * Finds the adoption conflict review's merged result, makes it N1 and verifies it (step 6).
   *
   * @param workspace - the scratch clone and the adopted repository.
   * @param record - the recorded adoption; nothing happens when it already has N1.
   * @param layout - the layout, which names the integrated branch.
   * @param collector - receives step 6's finding.
   * @returns the updated record and the invariant, or `null` when there is no merged review.
   */
  private async adoptReviewedTip(
    workspace: IAdoptionWorkspace,
    record: IAdoptionRecord,
    layout: IAdoptionLayout,
    collector: DiagnosticCollector,
  ): Promise<IVerifiedAdoption | null> {
    const { conflict } = record.integration;
    const reviewedTip =
      conflict === null ? null : await this.fetchReviewedTip(workspace, conflict.conflictingCommit);
    if (conflict === null || reviewedTip === null) {
      return null;
    }
    const integration: IAdoptionIntegration = {
      ...record.integration,
      adoptedIntegrated: reviewedTip,
      conflict: null,
      resolvedPaths: conflict.conflictingPaths,
    };
    await this.parts.gitBranchService.updateBranches(workspace.clonePath, [
      {
        branch: layout.integratedBranch,
        expectedTip: integration.baseIntegrated,
        target: reviewedTip,
      },
    ]);
    const invariant = await this.parts.migrateModule.adoptionInvariantService.verify({
      clonePath: workspace.clonePath,
      layout,
      integration,
      releaseManagedPaths: [],
      collector,
    });
    const reviewedRecord: IAdoptionRecord = { ...record, integration };
    if (invariant?.isHeld === true) {
      await this.parts.migrateModule.adoptionWorkspaceService.recordAdoption(
        workspace,
        reviewedRecord,
      );
    }
    return { record: reviewedRecord, invariant };
  }

  /**
   * Fetches the remote's `integrated--merge-conflict` into the clone when the review merged into
   * it: when it contains the conflicting commit G1.
   *
   * @param workspace - the scratch clone and the adopted repository, whose `origin` is read.
   * @param conflictingCommit - G1.
   * @returns the reviewed tip, or `null` while the review is unmerged or the branch is gone.
   */
  private async fetchReviewedTip(
    workspace: IAdoptionWorkspace,
    conflictingCommit: string,
  ): Promise<string | null> {
    const { gitRepositoryService, gitBranchService } = this.parts;
    const fetchUrl = await gitRepositoryService.readRemoteUrl(
      workspace.sourcePath,
      productionRemote,
    );
    const remoteTip =
      fetchUrl === null
        ? null
        : await gitBranchService.readRemoteTip(
            workspace.clonePath,
            fetchUrl,
            integratedConflictBranch,
          );
    if (fetchUrl === null || remoteTip === null) {
      return null;
    }
    const tip = await gitRepositoryService.clones.fetchRevision(workspace.clonePath, {
      sourcePath: fetchUrl,
      revision: `refs/heads/${integratedConflictBranch}`,
      ref: reviewedIntegrationRef,
    });
    const isMerged = await gitBranchService.isAncestor(workspace.clonePath, conflictingCommit, tip);
    return isMerged ? tip : null;
  }

  /**
   * Runs `revertPushed` in a fresh clone of the push target with `origin` configured, beside the
   * scratch clone, and deletes it afterwards whatever happened.
   *
   * @param workspace - the scratch clone, beside which the fresh clone is made.
   * @param record - the integrated branch, the forge repository and step 5's commits.
   * @param pushTarget - where `git push origin` in the adopted repository pushes.
   * @returns the rollback.
   */
  private async revertPushed(
    workspace: IAdoptionWorkspace,
    record: IAdoptionRecord,
    pushTarget: string,
  ): Promise<IAdoptionRollback> {
    const freshClone = `${workspace.clonePath}${rollbackCloneSuffix}`;
    await this.parts.gitRepositoryService.clones.cloneRemote(pushTarget, freshClone);
    try {
      const { adoptionRollbackService } = this.parts.migrateModule.createAdoptionForgeSteps(
        this.parts.createForgeHost(record.forgeRepository),
      );
      return await adoptionRollbackService.revertPushed({
        repositoryPath: freshClone,
        remote: productionRemote,
        integratedBranch: record.integratedBranch,
        integration: record.integration,
      });
    } finally {
      await rm(freshClone, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    }
  }
}
