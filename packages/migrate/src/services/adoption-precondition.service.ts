import { DiagnosticSeverity, type DiagnosticCollector } from '@stainlex/diagnostics';
import { hostedStainlessBotName } from '@stainlex/repo';

import { shortHashLength } from '../constants/adoption-layout.constant.js';
import { appAccessManualStep } from '../constants/adoption-precondition.constant.js';
import { AdoptionRepositoryUnsafeException } from '../exceptions/adoption-repository-unsafe.exception.js';
import type { IAdoptionPreconditionParts } from '../interfaces/i-adoption-precondition-parts.js';
import type { IAdoptionPreconditionRequest } from '../interfaces/i-adoption-precondition-request.js';
import type { IAdoptionPreconditions } from '../interfaces/i-adoption-preconditions.js';

/** A remote-tracking ref's branch name, from `refs/remotes/<remote>/<name>`. */
const remoteBranchPattern = /^refs\/remotes\/[^/]+\/(.+)$/;

/** The prefix of a remote-tracking ref, dropped to name it as `<remote>/<branch>`. */
const remoteRefPrefix = 'refs/remotes/';

/**
 * Step 1 of `stainlex adopt` (F46, repo adoption §2): the preconditions that git's stores can show,
 * and the one that they cannot, printed as a manual step.
 *
 * @remarks
 * - Precondition 1: a commit authored by the hosted generator's bot after `--frozen-at`, on any
 *   branch, raises `Adoption/StainlessBotActive` (Error). Whether the GitHub App still has write
 *   access cannot be read with a user token, so that is returned as a manual step.
 * - Precondition 2: a `+` in `git cherry <integrated> generated` raises
 *   `Adoption/GeneratedNotIntegrated` (Fatal).
 * - Precondition 3, the input-pinning ladder, is not here: it is task 619's step, which the
 *   pipeline runs after this one.
 * - Precondition 4 returns a typed refusal (`AdoptionRepositoryUnsafeException`, exit `2`, F42) naming
 *   the branch, for the caller to throw after reporting 1 and 2: a dirty working tree, an integrated
 *   branch behind its remote-tracking copy (the exported mirror), or one that has diverged from it.
 * - Every read goes through `GitRepositoryService`; nothing is fetched, cloned or written, and the
 *   index is not refreshed. Findings go to the collector and are never thrown.
 */
export class AdoptionPreconditionService {
  /**
   * @param parts - the git service the repository is read through.
   */
  constructor(private readonly parts: IAdoptionPreconditionParts) {}

  /**
   * Checks preconditions 1, 2 and 4.
   *
   * @param request - the repository, its layout, the freeze time and the collector.
   * @returns the steps the user must verify by hand, and the refusal precondition 4 raised, if any.
   * @throws GitCommandFailedException when git cannot read the repository.
   * @remarks
   * Precondition 4's refusal is returned, not thrown, so the findings of 1 and 2 are not lost: the
   * caller reports them all, then throws the refusal (exit 2).
   */
  async checkPreconditions(request: IAdoptionPreconditionRequest): Promise<IAdoptionPreconditions> {
    await this.checkFrozen(request);
    await this.checkIntegrated(request);
    return { manualSteps: [appAccessManualStep], refusal: await this.findUnsafeState(request) };
  }

  /**
   * Precondition 1: the bot has written nothing since the freeze.
   *
   * @param request - the repository, the freeze time and the collector.
   */
  private async checkFrozen(request: IAdoptionPreconditionRequest): Promise<void> {
    const { repositoryPath, frozenAt, collector } = request;
    const botCommits = await this.parts.gitRepositoryService.history.listAuthoredCommitsAfter(
      repositoryPath,
      hostedStainlessBotName,
      frozenAt.getTime(),
    );
    const [newest = ''] = botCommits;
    if (botCommits.length > 0) {
      this.raise(
        collector,
        'Adoption/StainlessBotActive',
        DiagnosticSeverity.error,
        `${String(botCommits.length)} commit(s) authored by the hosted generator's bot came after the freeze at ${frozenAt.toISOString()} (for example ${newest.slice(0, shortHashLength)}). Stainless is not frozen.`,
      );
    }
  }

  /**
   * Precondition 2: every generated commit has reached the integrated branch.
   *
   * @param request - the repository, its layout and the collector.
   */
  private async checkIntegrated(request: IAdoptionPreconditionRequest): Promise<void> {
    const { repositoryPath, layout, collector } = request;
    const pending = await this.parts.gitRepositoryService.history.listUnintegratedCommits(
      repositoryPath,
      layout.integratedRef,
      layout.generatedRef,
    );
    if (pending.length > 0) {
      this.raise(
        collector,
        'Adoption/GeneratedNotIntegrated',
        DiagnosticSeverity.fatal,
        `${String(pending.length)} generated commit(s) have not reached ${layout.integratedBranch}. Resolve the open conflict PR in Stainless while access lasts, or merge the exported integrated--merge-conflict resolution by hand.`,
      );
    }
  }

  /**
   * Precondition 4: the user's working tree is clean, read in place without taking a lock, and the
   * integrated branch still contains the tip of every remote-tracking copy of it, read in the
   * scratch clone.
   *
   * @param request - the repository and its layout.
   * @returns the refusal for the first thing wrong, or `null` when the repository is safe.
   */
  private async findUnsafeState(
    request: IAdoptionPreconditionRequest,
  ): Promise<AdoptionRepositoryUnsafeException | null> {
    const { repositoryPath, sourcePath, layout } = request;
    // The one read of the user's repository in place: a scratch clone is always clean.
    const status = await this.parts.gitRepositoryService.history.readWorkingTreeStatus(sourcePath);
    if (status.isDirty) {
      return new AdoptionRepositoryUnsafeException(
        sourcePath,
        status.branch,
        'its working tree has uncommitted changes',
      );
    }
    return this.findLostMirrorTip(repositoryPath, sourcePath, layout.integratedBranch);
  }

  /**
   * Compares the local integrated branch with each remote-tracking copy of it, which is the
   * exported mirror's tip in a clone. A bare mirror has no other copy, so it has nothing to lose.
   *
   * @param repositoryPath - the scratch clone, which holds the user's refs verbatim.
   * @param sourcePath - the user's repository, named in a refusal.
   * @param branch - the integrated branch's short name.
   * @returns a refusal naming the branch when it is behind a copy (fetch and fast-forward) or has
   *   diverged from one (it was force-pushed); `null` when it contains every copy's tip.
   */
  private async findLostMirrorTip(
    repositoryPath: string,
    sourcePath: string,
    branch: string,
  ): Promise<AdoptionRepositoryUnsafeException | null> {
    const { history } = this.parts.gitRepositoryService;
    const localRef = `refs/heads/${branch}`;
    const refs = await history.listBranchRefs(repositoryPath);
    if (!refs.includes(localRef)) {
      return null;
    }
    const localTip = await history.resolveRevision(repositoryPath, localRef);
    for (const mirrorRef of refs.filter((ref) => remoteBranchPattern.exec(ref)?.[1] === branch)) {
      const [mirrorTip, mergeBase] = await Promise.all([
        history.resolveRevision(repositoryPath, mirrorRef),
        history.findMergeBase(repositoryPath, localRef, mirrorRef),
      ]);
      const mirrorName = mirrorRef.replace(remoteRefPrefix, '');
      if (mergeBase === localTip && mirrorTip !== localTip) {
        return new AdoptionRepositoryUnsafeException(
          sourcePath,
          branch,
          `${branch} is behind '${mirrorName}': fetch and fast-forward first`,
        );
      }
      if (mergeBase !== mirrorTip) {
        return new AdoptionRepositoryUnsafeException(
          sourcePath,
          branch,
          `${branch} has diverged from '${mirrorName}': it was force-pushed or rewritten`,
        );
      }
    }
    return null;
  }

  /**
   * Raises one finding.
   *
   * @param collector - receives it.
   * @param code - the diagnostic code.
   * @param severity - its severity.
   * @param message - the sentence.
   */
  private raise(
    collector: DiagnosticCollector,
    code: string,
    severity: DiagnosticSeverity,
    message: string,
  ): void {
    collector.add({
      code,
      severity,
      message,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    });
  }
}
