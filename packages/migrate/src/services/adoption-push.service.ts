import { FailOnThreshold } from '@stainlex/diagnostics';
import {
  generatedBranch,
  generatedConflictBranch,
  integratedConflictBranch,
  type IReviewRequest,
  productionRemote,
} from '@stainlex/repo';

import { adoptionCommitSubject } from '../constants/adoption-integration.constant.js';
import { adoptionReviewBranch } from '../constants/adoption-rollback.constant.js';
import { AdoptionPushRefusedException } from '../exceptions/adoption-push-refused.exception.js';
import { AdoptionPushRemoteMissingException } from '../exceptions/adoption-push-remote-missing.exception.js';
import type { IAdoptionPush } from '../interfaces/i-adoption-push.js';
import type { IAdoptionPushParts } from '../interfaces/i-adoption-push-parts.js';
import type { IAdoptionPushRequest } from '../interfaces/i-adoption-push-request.js';

/**
 * Publishes an adoption from the scratch clone: `stainlex adopt --push`, M7 design §3.3 step 9 and
 * appendix §C.
 *
 * @remarks
 * - **Refused first.** While the run holds an unsuppressed Error or Fatal, nothing runs: no git
 *   command, no forge call (`adoptionPushRefused`, exit `1`).
 * - **Where it pushes.** The scratch clone has no remote, so nothing in it can push back by
 *   accident (M7 design §3.3, decision 2). `--push` pushes from it to the configured `url` of
 *   the adopted repository's `origin` (the remote name `build --integrate --push` pushes to), and
 *   adds no remote to the clone (stainlex's own choice, UNCONFIRMED). A `pushurl` is not read, and a
 *   relative path would resolve against the scratch clone, not the adopted repository.
 * - **What it pushes.** G1 to `generated` as a fast-forward of G0, never as a PR, which would merge
 *   it and break "G1 is a child of G0"; N1 to `stainlex/adopt`. Both local branches are first
 *   placed at the request's commits, compare-and-swapped (`generated` from G0, `stainlex/adopt` from
 *   absent), so the push carries exactly G1 and N1. The
 *   integrated branch is never pushed: N1 reaches it only through the PR, reviewed by a human (P5).
 *   Both go in one `--atomic` push, so the remote takes both or neither, and every refspec is
 *   `refs/heads/<b>:refs/heads/<b>`: there is never a `--force`, `--force-with-lease` or `+`
 *   refspec. A remote `generated` past G0 refuses the fast-forward, and nothing lands.
 * - **The PR.** One PR from `stainlex/adopt` into the integrated branch, found again rather than
 *   reopened on a second call. Its head is N1, which is what the rollback after `--push`
 *   recognises as this adoption's PR. Its title is G1's subject; its body is stainlex's own
 *   wording (UNCONFIRMED).
 * - **On a conflict** there is no N1: `generated` and M6's two conflict branches are pushed in the
 *   same atomic push, and the caller then opens the one review with
 *   `AdoptionIntegrationService.requestConflictReview`, as task 622 split it.
 */
export class AdoptionPushService {
  /**
   * @param parts - git, the branches, the forge's review requests and the fail-on policy.
   */
  constructor(private readonly parts: IAdoptionPushParts) {}

  /**
   * Pushes G1 and N1 (or the conflict branches) and opens the adoption PR.
   *
   * @param request - the scratch clone, the integrated branch, step 5's commits and the run's
   *   unsuppressed diagnostics.
   * @returns the URL pushed to, the branches pushed, and the PR (`null` on a conflict).
   * @throws AdoptionPushRefusedException when an Error or Fatal remains; nothing ran.
   * @throws AdoptionPushRemoteMissingException when the adopted repository has no `origin`.
   * @throws GitCommandFailedException when the clone's `generated` is at neither G0 nor G1, or a
   *   `stainlex/adopt` it already holds is not N1; nothing is pushed.
   * @throws PushRejectedException when the remote refuses the fast-forward; neither branch lands.
   * @throws ForgeRequestFailedException when the forge refuses; a second call pushes nothing new
   *   and opens the PR.
   */
  async push(request: IAdoptionPushRequest): Promise<IAdoptionPush> {
    this.assertNoError(request);
    const { workspace, integration } = request;
    const remoteUrl = await this.parts.gitRepositoryService.readRemoteUrl(
      workspace.sourcePath,
      productionRemote,
    );
    if (remoteUrl === null) {
      throw new AdoptionPushRemoteMissingException(workspace.sourcePath, productionRemote);
    }
    const { adoptedIntegrated } = integration;
    const pushedBranches =
      adoptedIntegrated === null
        ? [generatedBranch, integratedConflictBranch, generatedConflictBranch]
        : [generatedBranch, adoptionReviewBranch];
    const { clonePath } = workspace;
    await this.placeLocalBranch(clonePath, generatedBranch, [
      integration.baseGenerated,
      integration.adoptedGenerated,
    ]);
    if (adoptedIntegrated !== null) {
      await this.placeLocalBranch(clonePath, adoptionReviewBranch, [null, adoptedIntegrated]);
    }
    await this.parts.gitRepositoryService.pushFastForward(clonePath, remoteUrl, pushedBranches, {
      isAtomic: true,
    });
    const reviewRequest =
      adoptedIntegrated === null ? null : await this.findOrOpenReviewRequest(request);
    return { remoteUrl, pushedBranches, reviewRequest };
  }

  /**
   * Refuses a run that still holds an unsuppressed Error or Fatal.
   *
   * @param request - the run's unsuppressed diagnostics.
   * @throws AdoptionPushRefusedException naming their codes.
   */
  private assertNoError(request: IAdoptionPushRequest): void {
    const { failOnPolicyService } = this.parts;
    const failing = request.diagnostics.filter((diagnostic) =>
      failOnPolicyService.isFailing([diagnostic], FailOnThreshold.error),
    );
    if (failing.length > 0) {
      throw new AdoptionPushRefusedException(failing.map((diagnostic) => diagnostic.code));
    }
  }

  /**
   * Places a local branch at the commit to push, compare-and-swapped from where it may be; does
   * nothing when it is already there.
   *
   * @param clonePath - the scratch clone.
   * @param branch - the branch, by name.
   * @param expectedAndTarget - where it may be (`null` for absent) and the commit it goes to.
   * @throws GitCommandFailedException when the branch is anywhere else; it is not moved.
   */
  private async placeLocalBranch(
    clonePath: string,
    branch: string,
    [expectedTip, target]: readonly [string | null, string],
  ): Promise<void> {
    const { gitBranchService } = this.parts;
    const tip = await gitBranchService.findTip(clonePath, `refs/heads/${branch}`);
    if (tip !== target) {
      await gitBranchService.updateBranches(clonePath, [{ branch, expectedTip, target }]);
    }
  }

  /**
   * Finds the open adoption PR, or opens it.
   *
   * @param request - the integrated branch and step 5's commits.
   * @returns the PR as the forge holds it.
   */
  private async findOrOpenReviewRequest(request: IAdoptionPushRequest): Promise<IReviewRequest> {
    const { integratedBranch, integration } = request;
    const { reviewRequestHost } = this.parts;
    const existing = await reviewRequestHost.findReviewRequest(
      adoptionReviewBranch,
      integratedBranch,
    );
    return (
      existing ??
      reviewRequestHost.openReviewRequest({
        head: adoptionReviewBranch,
        base: integratedBranch,
        title: adoptionCommitSubject,
        body:
          `Adopts the stainlex generator. '${generatedBranch}' now carries ` +
          `${integration.adoptedGenerated}, a fast-forward over the last Stainless commit ` +
          `${integration.baseGenerated}. This PR brings the same generator drift onto ` +
          `'${integratedBranch}' as ${integration.adoptedIntegrated ?? ''}, and custom code is ` +
          `unchanged (repo adoption §4 step 6).`,
      })
    );
  }
}
