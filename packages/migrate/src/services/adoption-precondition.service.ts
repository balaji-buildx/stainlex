import { DiagnosticSeverity, type DiagnosticCollector } from '@stainlex/diagnostics';
import { hostedStainlessBotName } from '@stainlex/repo';

import { appAccessManualStep } from '../constants/adoption-precondition.constant.js';
import { AdoptionRepositoryUnsafeException } from '../exceptions/adoption-repository-unsafe.exception.js';
import type { IAdoptionPreconditionParts } from '../interfaces/i-adoption-precondition-parts.js';
import type { IAdoptionPreconditionRequest } from '../interfaces/i-adoption-precondition-request.js';
import type { IAdoptionPreconditions } from '../interfaces/i-adoption-preconditions.js';

/** A remote-tracking ref's branch name, from `refs/remotes/<remote>/<name>`. */
const remoteBranchPattern = /^refs\/remotes\/[^/]+\/(.+)$/;

/** The leading characters of a commit hash that name it in a message. */
const shortHashLength = 12;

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
 * - Precondition 4 refuses with a typed exception (exit `2`, F42), naming the branch: a dirty working
 *   tree, or an integrated branch that lacks commits its remote-tracking copy (the exported mirror)
 *   has. It runs after 1 and 2 and throws, so only an unsafe repository loses their findings.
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
   * @returns the steps the user must verify by hand.
   * @throws AdoptionRepositoryUnsafeException when the working tree is dirty or the integrated tip
   *   lost commits (exit 2).
   * @throws GitCommandFailedException when git cannot read the repository.
   */
  async check(request: IAdoptionPreconditionRequest): Promise<IAdoptionPreconditions> {
    await this.checkFrozen(request);
    await this.checkIntegrated(request);
    await this.assertRepositorySafe(request);
    return { manualSteps: [appAccessManualStep] };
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
   * Precondition 4: the working tree is clean, and the integrated branch still contains the tip of
   * every remote-tracking copy of it.
   *
   * @param request - the repository and its layout.
   * @throws AdoptionRepositoryUnsafeException when either fails.
   */
  private async assertRepositorySafe(request: IAdoptionPreconditionRequest): Promise<void> {
    const { repositoryPath, layout } = request;
    const { history } = this.parts.gitRepositoryService;
    const status = await history.readWorkingTreeStatus(repositoryPath);
    if (status.isDirty) {
      throw new AdoptionRepositoryUnsafeException(
        repositoryPath,
        status.branch,
        'its working tree has uncommitted changes',
      );
    }
    const localRef = `refs/heads/${layout.integratedBranch}`;
    const refs = await history.listBranchRefs(repositoryPath);
    if (!refs.includes(localRef)) {
      return;
    }
    const mirrorRefs = refs.filter(
      (ref) => remoteBranchPattern.exec(ref)?.[1] === layout.integratedBranch,
    );
    for (const mirrorRef of mirrorRefs) {
      const [mirrorTip, mergeBase] = await Promise.all([
        history.resolveRevision(repositoryPath, mirrorRef),
        history.findMergeBase(repositoryPath, localRef, mirrorRef),
      ]);
      if (mergeBase !== mirrorTip) {
        throw new AdoptionRepositoryUnsafeException(
          repositoryPath,
          layout.integratedBranch,
          `${layout.integratedBranch} does not contain the tip of ${mirrorRef}`,
        );
      }
    }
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
