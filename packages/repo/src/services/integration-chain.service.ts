import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';

import {
  defaultReleaseBranch,
  generatedConflictBranch,
  integratedConflictBranch,
  nextBranch,
} from '../constants/conflict-review.constant.js';
import { generatedBranch, productionRemote } from '../constants/generated-commit.constant.js';
import { ConflictReviewNotResumableException } from '../exceptions/conflict-review-not-resumable.exception.js';
import { IntegrateRepoInvalidException } from '../exceptions/integrate-repo-invalid.exception.js';
import type { IConflictReviewState } from '../interfaces/i-conflict-review-state.js';
import type { IIntegrationBaseline } from '../interfaces/i-integration-baseline.js';
import type { IIntegrationChainParts } from '../interfaces/i-integration-chain-parts.js';
import type { IIntegrationChainRequest } from '../interfaces/i-integration-chain-request.js';
import type { IIntegrationConflict } from '../interfaces/i-integration-conflict.js';
import type { IProductionCloneRequest } from '../interfaces/i-production-clone-request.js';
import type { IQueuePickOutcome } from '../interfaces/i-queue-pick-outcome.js';

/**
 * Carries a clone's queued generated commits onto its integrated branch after `build --integrate`
 * commits onto `generated` (F37 merge chain; M6 design §3.2.3–4, §3.2.6): pause, resume, cherry-pick
 * the queue in order, check the custom-code invariant, open a conflict review, push.
 *
 * @remarks
 * Read from the repository alone, so no CI memory is needed:
 * - an unmerged conflict review pauses integration: the build reaches `generated` only and raises
 *   `Repo/IntegrationPaused` (under `--resume`, it fails instead);
 * - a merged one resumes: the integrated branch fast-forwards to it, and both conflict branches are
 *   deleted once the invariant holds;
 * - the queue is then cherry-picked in order; the first conflict stops it and opens a review. The AST
 *   merge (tasks 560–563, held by ON-36) is not wired yet, so every conflict goes to review;
 * - the invariant compares the custom code before and after the whole run. On a Fatal both local
 *   branches are reset, no review is opened, and nothing is pushed.
 *
 * Stainlex-own, UNCONFIRMED against Stainless: the integrated branch is `next` when the clone or
 * `origin` has one, else the release branch (`production_repo`'s `#branch`, else `main`); a review
 * still open under `--resume` fails the run.
 */
export class IntegrationChainService {
  /**
   * @param parts - git, the branches, the merge chain, the invariant and the conflict review.
   */
  constructor(private readonly parts: IIntegrationChainParts) {}

  /**
   * Finds the clone's integrated branch before anything is built, creating the local branch from
   * `origin`'s copy when only that exists.
   *
   * @param clone - the target, its clone and its `production_repo`.
   * @returns the integrated branch's name: `next`, else the release branch. When neither exists
   *   (a new SDK), the release branch's name, and `integrate` starts it (ON-42).
   * @throws IntegrateRepoInvalidException when that branch is checked out, even unborn: moving or
   *   creating it would desync that checkout (P5). The message says to detach first.
   * @throws GitCommandFailedException when git cannot run.
   */
  async prepareIntegratedBranch(clone: IProductionCloneRequest): Promise<string> {
    const { outputPath, productionRepo } = clone;
    const [, releaseBranch = defaultReleaseBranch] = (productionRepo ?? '').split('#');
    const branches = this.parts.generatedBranchService;
    let integratedBranch = releaseBranch;
    for (const branch of [nextBranch, releaseBranch]) {
      if (await branches.ensureLocalBranch(outputPath, branch, productionRemote)) {
        integratedBranch = branch;
        break;
      }
    }
    if (await branches.isBranchCheckedOut(outputPath, integratedBranch)) {
      throw new IntegrateRepoInvalidException(
        clone.target,
        outputPath,
        `its integrated branch '${integratedBranch}' is checked out, and integrating onto it would ` +
          "desync that checkout; detach first ('git switch --detach', or in a clone with no " +
          "commits yet 'git switch --orphan <another-branch>')",
      );
    }
    return integratedBranch;
  }

  /**
   * Runs the merge chain for one clone, after its build was committed onto `generated`.
   *
   * @param request - the clone, its target and integrated branch, what was committed, and the flags.
   * @param collector - receives `Repo/IntegrationPaused`, `Repo/ConflictPrOpened` and
   *   `Repo/CustomCodeChanged`.
   * @returns `true` after starting a missing integrated branch at the `generated` tip (ON-42);
   *   `false` when the custom-code invariant failed (`Repo/CustomCodeChanged` raised, both
   *   branches reset, nothing pushed), else `true`: the branches are integrated and, under
   *   `--push`, pushed, or the build was paused on `generated`.
   * @throws ConflictReviewNotResumableException under `--resume` with the review unmerged, or when
   *   the integrated branch cannot fast-forward to the merged review.
   * @throws IntegrationBaseNotFoundException when the integrated and generated branches share no
   *   history (ON-37).
   * @throws PushRejectedException when the remote rejects every push attempt.
   * @throws GitCommandFailedException when git cannot run, or a branch is checked out or moved.
   */
  async integrate(
    request: IIntegrationChainRequest,
    collector: DiagnosticCollector,
  ): Promise<boolean> {
    const { repositoryPath, integratedBranch } = request;
    if (await this.startMissingIntegratedBranch(request, collector)) {
      return true;
    }
    const review = await this.readReview(request);
    const mergedTip = review?.mergedTip ?? null;
    if (review !== null && mergedTip === null) {
      await this.pause(request, review, collector);
      return true;
    }
    const before = await this.captureStateAndResume(request, review, mergedTip);
    const picked = await this.pickQueue(repositoryPath, integratedBranch);
    if (!(await this.checkCustomCode(request, before, picked.newGenerated, collector))) {
      return false;
    }
    await this.publish(request, review, picked.conflict, collector);
    return true;
  }

  /**
   * Starts the integrated branch of a new SDK, when it does not exist, at the `generated` tip and
   * integrates nothing: there is no custom code yet to carry (ON-42). Pushes both branches under
   * `--push`.
   *
   * @param request - the clone, its target, its integrated branch and the flags.
   * @param collector - receives `Repo/IntegratedBranchStarted`.
   * @returns whether the branch was missing and has been started; `false` leaves it alone.
   * @throws GitCommandFailedException when the branch appeared meanwhile or is checked out.
   */
  private async startMissingIntegratedBranch(
    request: IIntegrationChainRequest,
    collector: DiagnosticCollector,
  ): Promise<boolean> {
    const { repositoryPath, integratedBranch } = request;
    const integratedRef = `refs/heads/${integratedBranch}`;
    if ((await this.parts.branches.findTip(repositoryPath, integratedRef)) !== null) {
      return false;
    }
    const generatedRef = `refs/heads/${generatedBranch}`;
    const generatedTip = await this.parts.git.resolveRevision(repositoryPath, generatedRef);
    await this.parts.branches.updateBranches(repositoryPath, [
      { branch: integratedBranch, expectedTip: null, target: generatedTip },
    ]);
    collector.add({
      code: 'Repo/IntegratedBranchStarted',
      severity: DiagnosticSeverity.note,
      message:
        `'${integratedBranch}' did not exist, so it starts at the '${generatedBranch}' commit ` +
        `${generatedTip}; there is no custom code to integrate yet.`,
      location: { spec: null, config: null, surface: null },
      target: request.target,
      fix: null,
    });
    if (request.isPushing) {
      await this.parts.git.pushFastForward(repositoryPath, productionRemote, [
        generatedBranch,
        integratedBranch,
      ]);
    }
    return true;
  }

  /**
   * Reads the conflict review, after bringing its remote-tracking refs up to `origin` under
   * `--push` (ON-44: a moved remote review is never skipped silently).
   *
   * @param request - the clone and the flags.
   * @returns the review, or `null` when there is none.
   */
  private async readReview(
    request: IIntegrationChainRequest,
  ): Promise<IConflictReviewState | null> {
    const { conflictReview } = this.parts;
    if (request.isPushing) {
      await conflictReview.syncRemote(request.repositoryPath);
    }
    return conflictReview.readState(request.repositoryPath);
  }

  /**
   * Leaves the build on `generated` while the review is open. Under `--push` it pushes `generated`,
   * the integrated branch (picks an earlier run without `--push` left local), and the review
   * branches that exist only locally, so the forge has the review to merge (F37 merge chain, step 4);
   * all fast-forward only.
   *
   * @param request - the clone and the flags.
   * @param review - the open review, with where its branches exist.
   * @param collector - receives `Repo/IntegrationPaused`.
   * @throws ConflictReviewNotResumableException under `--resume`.
   */
  private async pause(
    request: IIntegrationChainRequest,
    review: IConflictReviewState,
    collector: DiagnosticCollector,
  ): Promise<void> {
    if (request.isResuming) {
      throw new ConflictReviewNotResumableException(
        request.repositoryPath,
        `the review from '${generatedConflictBranch}' into '${integratedConflictBranch}' is not merged yet`,
      );
    }
    this.parts.conflictReview.reportPaused(request, collector);
    if (request.isPushing) {
      const { repositoryPath } = request;
      const unpublished = await this.parts.conflictReview.listUnpublishedBranches(
        repositoryPath,
        review,
      );
      await this.parts.git.pushFastForward(repositoryPath, productionRemote, [
        generatedBranch,
        request.integratedBranch,
        ...unpublished,
      ]);
    }
  }

  /**
   * Records what the integrated branch carried before this run, then resumes from a merged review.
   *
   * @param request - the clone and its integrated branch.
   * @param review - the conflict review, or `null` when there is none.
   * @param mergedTip - the merged review's tip, or `null` when there is nothing to resume.
   * @returns the custom-code baseline. With no review to resume: the integrated tip, the generated
   *   commit it carries, and no resolved paths. When resuming (or closing a review an interrupted
   *   run already fast-forwarded to): the integrated tip recorded just before the fast-forward
   *   (ON-44), the generated commit it carries (the opening merge's second parent: no generated
   *   commit lands while a review is open), and the paths the opening merge lists, so the human's
   *   resolution is always checked and a Fatal resets no further back than the recorded tip.
   */
  private async captureStateAndResume(
    request: IIntegrationChainRequest,
    review: IConflictReviewState | null,
    mergedTip: string | null,
  ): Promise<IIntegrationBaseline> {
    const { repositoryPath, integratedBranch } = request;
    const { git } = this.parts;
    if (review === null || mergedTip === null) {
      const integratedRef = `refs/heads/${integratedBranch}`;
      return {
        previousIntegrated: await git.resolveRevision(repositoryPath, integratedRef),
        previousGenerated: await this.parts.mergeChain.findQueueBase(
          repositoryPath,
          integratedBranch,
          generatedBranch,
        ),
        resolvedPaths: [],
        isClosingReview: false,
      };
    }
    await this.assertReviewNotCheckedOut(repositoryPath, review);
    const previousGenerated = await git.resolveRevision(repositoryPath, `${review.openingMerge}^2`);
    const previousIntegrated = await this.parts.conflictReview.resume(
      repositoryPath,
      integratedBranch,
      review,
      mergedTip,
    );
    return {
      previousIntegrated,
      previousGenerated,
      resolvedPaths: review.conflictingPaths,
      isClosingReview: true,
    };
  }

  /**
   * Refuses to resume while a conflict branch is checked out, before anything moves: the resume
   * deletes both, which would leave that checkout on a deleted branch.
   *
   * @param repositoryPath - the clone's working directory.
   * @param review - the merged review, with its local branches.
   * @throws ConflictReviewNotResumableException when one is checked out.
   */
  private async assertReviewNotCheckedOut(
    repositoryPath: string,
    review: IConflictReviewState,
  ): Promise<void> {
    for (const { branch } of review.localBranches) {
      if (await this.parts.generatedBranchService.isBranchCheckedOut(repositoryPath, branch)) {
        throw new ConflictReviewNotResumableException(
          repositoryPath,
          `'${branch}' is checked out; switch away from it (for example 'git switch --detach') first`,
        );
      }
    }
  }

  /**
   * Cherry-picks the queue onto the integrated branch in order, stopping at the first conflict.
   *
   * @param repositoryPath - the clone's working directory.
   * @param integratedBranch - the integrated branch, by name.
   * @returns the generated commit the integrated branch carries afterwards, and the conflict that
   *   stopped the queue, or `null` when every commit landed.
   */
  private async pickQueue(
    repositoryPath: string,
    integratedBranch: string,
  ): Promise<IQueuePickOutcome> {
    const { mergeChain } = this.parts;
    const queue = await mergeChain.listQueue(repositoryPath, integratedBranch, generatedBranch);
    let carried = queue.base;
    for (const commit of queue.commits) {
      const outcome = await mergeChain.integrate(repositoryPath, integratedBranch, commit);
      if (outcome.commit === null) {
        const conflictingPaths = outcome.conflictingPaths;
        const conflict = {
          previousGenerated: carried,
          conflictingCommit: commit,
          conflictingPaths,
        };
        return { newGenerated: carried, conflict };
      }
      carried = commit;
    }
    return { newGenerated: carried, conflict: null };
  }

  /**
   * Runs the custom-code invariant over the whole run: always when a merged review is being
   * resumed or closed, so a review is never closed unchecked; otherwise when the integrated branch
   * moved.
   *
   * @param request - the clone and what this build committed.
   * @param before - the generated commit and tip the integrated branch had, and the resolved paths.
   * @param newGenerated - the generated commit the integrated branch carries now.
   * @param collector - receives `Repo/CustomCodeChanged`.
   * @returns whether the custom code held; when not, both branches were reset.
   */
  private async checkCustomCode(
    request: IIntegrationChainRequest,
    before: IIntegrationBaseline,
    newGenerated: string,
    collector: DiagnosticCollector,
  ): Promise<boolean> {
    const { repositoryPath, integratedBranch, committedGenerated } = request;
    const { git, branches } = this.parts;
    const { isClosingReview, ...baseline } = before;
    const integratedTip = await git.resolveRevision(
      repositoryPath,
      `refs/heads/${integratedBranch}`,
    );
    if (!isClosingReview && integratedTip === baseline.previousIntegrated) {
      return true;
    }
    const generatedTip = await git.resolveRevision(repositoryPath, `refs/heads/${generatedBranch}`);
    const generatedBefore =
      committedGenerated === null
        ? null
        : await branches.findTip(repositoryPath, `${committedGenerated}^`);
    const outcome = await this.parts.invariant.check(
      {
        ...baseline,
        repositoryPath,
        generatedBranch,
        integratedBranch,
        newGenerated,
        generatedResetTarget: generatedBefore ?? generatedTip,
        // The configured `extra-files` join here with the release-please config (task 572).
        releaseManagedPaths: [],
      },
      collector,
    );
    return outcome.isHeld;
  }

  /**
   * Closes a resumed review, opens a new one for a conflict, and pushes under `--push`: the
   * branches that moved first, then the old review's deletion, then the new review's branches, so a
   * failed push never leaves `origin` without both the review and its resolution.
   *
   * @param request - the clone, its target and the flags.
   * @param review - the review this run resumed from, or `null`.
   * @param conflict - the conflict that stopped the queue, or `null`.
   * @param collector - receives `Repo/ConflictPrOpened`.
   */
  private async publish(
    request: IIntegrationChainRequest,
    review: IConflictReviewState | null,
    conflict: IIntegrationConflict | null,
    collector: DiagnosticCollector,
  ): Promise<void> {
    const { repositoryPath, integratedBranch, isPushing } = request;
    const { git, conflictReview } = this.parts;
    if (review !== null) {
      await conflictReview.closeLocally(repositoryPath, review);
    }
    if (conflict !== null) {
      await conflictReview.open(repositoryPath, integratedBranch, conflict);
    }
    if (isPushing) {
      await git.pushFastForward(repositoryPath, productionRemote, [
        generatedBranch,
        integratedBranch,
      ]);
      if (review !== null) {
        await conflictReview.closeOnRemote(repositoryPath, review);
      }
      if (conflict !== null) {
        await git.pushFastForward(repositoryPath, productionRemote, [
          integratedConflictBranch,
          generatedConflictBranch,
        ]);
      }
    }
    if (conflict !== null) {
      await conflictReview.requestReview(request, conflict, collector);
    }
  }
}
