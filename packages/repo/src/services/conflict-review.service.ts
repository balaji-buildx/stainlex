import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';

import {
  conflictingPathTrailerKey,
  conflictMergeText,
  generatedConflictBranch,
  integratedConflictBranch,
} from '../constants/conflict-review.constant.js';
import {
  generatedBranch,
  generatedCommitTrailerKey,
  productionRemote,
} from '../constants/generated-commit.constant.js';
import { ConflictReviewNotResumableException } from '../exceptions/conflict-review-not-resumable.exception.js';
import type { IBranchTip } from '../interfaces/i-branch-tip.js';
import type { IConflictReviewState } from '../interfaces/i-conflict-review-state.js';
import type { IIntegrationChainRequest } from '../interfaces/i-integration-chain-request.js';
import type { IIntegrationConflict } from '../interfaces/i-integration-conflict.js';
import type { IReviewRequestHost } from '../ports/review-request-host.port.js';
import type { GitBranchService } from './git-branch.service.js';
import type { GitRepositoryService } from './git-repository.service.js';

/** The conflict branches, in the order they are read, created and deleted. */
const conflictBranches: readonly string[] = [integratedConflictBranch, generatedConflictBranch];

/**
 * The conflict review (F37 merge chain, step 4; M6 design §3.2.3.3–4): when a generated commit's
 * cherry-pick leaves files unmerged, two branches and a review request from one into the other, and
 * later the resume.
 *
 * @remarks
 * Stainless's exact pull-request shape is UNCONFIRMED, so this one is stainlex's own:
 * - `integrated--merge-conflict` is the integrated tip with the previous generated commit merged in
 *   by `-s ours` (first parent: the integrated tip), so the review's merge base is that commit and
 *   the forge shows exactly the cherry-pick's conflict. The merge carries
 *   `Stainlex-Generated-Commit: <conflicting commit>`, so once the integrated branch fast-forwards to
 *   the merged review, the trailer queue resumes after it and never picks that commit again; and one
 *   `Stainlex-Conflicting-Path` per unmerged path, so a resume knows what the human resolved.
 * - `generated--merge-conflict` is the conflicting generated commit; the review goes from it into
 *   the first.
 * - Everything is read from the repository alone: a local branch, else `origin`'s remote-tracking
 *   one. The review counts as merged once its base branch contains the conflicting commit, so it
 *   must be merged with a merge commit; a squash or a rebase keeps integration paused.
 * - Branches are created only where none exists and deleted only from the tip read, locally in one
 *   ref transaction and on the remote with a leased `push --delete`: deleted and recreated, never
 *   overwritten.
 */
export class ConflictReviewService {
  /**
   * @param git - reads revisions and trailers.
   * @param branches - reads tips and ancestry, makes the merge, and moves and deletes branches.
   * @param host - holds the review request: a forge, or the local host.
   */
  constructor(
    private readonly git: GitRepositoryService,
    private readonly branches: GitBranchService,
    private readonly host: IReviewRequestHost,
  ) {}

  /**
   * Reads the conflict review the repository holds, if any.
   *
   * @param repositoryPath - the clone's working directory.
   * @returns the review's opening merge, the conflicting commit and paths, its merged tip (`null`
   *   while unmerged), and where its branches exist; or `null` when there is no review.
   * @throws ConflictReviewNotResumableException when a branch named `integrated--merge-conflict`
   *   holds no merge that stainlex made, so it is not a conflict review.
   * @throws GitCommandFailedException when git cannot run.
   */
  async readState(repositoryPath: string): Promise<IConflictReviewState | null> {
    const localBranches = await this.findTips(repositoryPath, 'refs/heads');
    const remoteBranches = await this.findTips(repositoryPath, `refs/remotes/${productionRemote}`);
    const reviewTips = [...localBranches, ...remoteBranches]
      .filter(({ branch }) => branch === integratedConflictBranch)
      .map(({ tip }) => tip);
    const [firstTip] = reviewTips;
    if (firstTip === undefined) {
      return null;
    }
    const openingMerge = await this.git.history.findNewestTrailerCommit(
      repositoryPath,
      firstTip,
      generatedCommitTrailerKey,
    );
    if (openingMerge === null) {
      throw new ConflictReviewNotResumableException(
        repositoryPath,
        `a branch named '${integratedConflictBranch}' exists but holds no merge that stainlex ` +
          'made, so it is not a conflict review; rename or delete that branch',
      );
    }
    const trailers = await this.git.history.readTrailers(repositoryPath, openingMerge);
    const valuesOf = (key: string): string[] =>
      trailers.filter((trailer) => trailer.key === key).map(({ value }) => value);
    const [conflictingCommit = ''] = valuesOf(generatedCommitTrailerKey);
    return {
      openingMerge,
      conflictingCommit,
      conflictingPaths: valuesOf(conflictingPathTrailerKey),
      mergedTip: await this.findMergedTip(repositoryPath, reviewTips, conflictingCommit),
      localBranches,
      remoteBranches,
    };
  }

  /**
   * Creates the two conflict branches for a generated commit whose cherry-pick conflicted. No
   * request is opened yet: a forge needs the branches pushed first.
   *
   * @param repositoryPath - the clone's working directory.
   * @param integratedBranch - the integrated branch, by name; it does not move.
   * @param conflict - the previous and the conflicting generated commit, and the unmerged paths.
   * @returns once both branches exist.
   * @throws GitCommandFailedException when either branch already exists (nothing is replaced), or
   *   git cannot run.
   */
  async open(
    repositoryPath: string,
    integratedBranch: string,
    conflict: IIntegrationConflict,
  ): Promise<void> {
    const integratedTip = await this.git.resolveRevision(
      repositoryPath,
      `refs/heads/${integratedBranch}`,
    );
    const merge = await this.branches.commitMerge(
      repositoryPath,
      integratedTip,
      conflict.previousGenerated,
      {
        text: conflictMergeText,
        trailers: [
          { key: generatedCommitTrailerKey, value: conflict.conflictingCommit },
          ...conflict.conflictingPaths.map((path) => ({
            key: conflictingPathTrailerKey,
            value: path,
          })),
        ],
      },
    );
    await this.branches.updateBranches(repositoryPath, [
      { branch: integratedConflictBranch, expectedTip: null, target: merge },
      { branch: generatedConflictBranch, expectedTip: null, target: conflict.conflictingCommit },
    ]);
  }

  /**
   * Opens the review request for the conflict branches (or finds the one already open) and raises
   * `Repo/ConflictPrOpened`.
   *
   * @param chain - the clone, its target and its integrated branch.
   * @param conflict - the conflicting commit and the unmerged paths.
   * @param collector - receives the Warning, naming the files and the local route.
   * @returns once the request is open.
   */
  async requestReview(
    chain: IIntegrationChainRequest,
    conflict: IIntegrationConflict,
    collector: DiagnosticCollector,
  ): Promise<void> {
    const request =
      (await this.host.findReviewRequest(generatedConflictBranch, integratedConflictBranch)) ??
      (await this.host.openReviewRequest({
        head: generatedConflictBranch,
        base: integratedConflictBranch,
        title: `Resolve a conflict between generated commit ${conflict.conflictingCommit.slice(0, 12)} and custom code`,
        body: this.describeLocalRoute(chain.integratedBranch, conflict),
      }));
    const where = request.url === null ? '' : ` at ${request.url}`;
    collector.add({
      code: 'Repo/ConflictPrOpened',
      severity: DiagnosticSeverity.warning,
      message:
        `Generated commit ${conflict.conflictingCommit} conflicts with custom code on ` +
        `'${chain.integratedBranch}' in ${conflict.conflictingPaths.join(', ')}; a review from ` +
        `'${generatedConflictBranch}' into '${integratedConflictBranch}' is open${where}, and ` +
        'integration is paused until it merges.',
      location: { spec: null, config: null, surface: null },
      target: chain.target,
      fix: this.describeResumeStep(),
    });
  }

  /**
   * Raises `Repo/IntegrationPaused` for a build that reached `generated` only.
   *
   * @param chain - the clone and its target.
   * @param collector - receives the Note.
   */
  reportPaused(chain: IIntegrationChainRequest, collector: DiagnosticCollector): void {
    collector.add({
      code: 'Repo/IntegrationPaused',
      severity: DiagnosticSeverity.note,
      message:
        `The conflict review from '${generatedConflictBranch}' into '${integratedConflictBranch}' ` +
        `is not merged, so this build reached '${generatedBranch}' only and waits in the queue.`,
      location: { spec: null, config: null, surface: null },
      target: chain.target,
      fix: this.describeResumeStep(),
    });
  }

  /**
   * Fast-forwards the integrated branch to the merged review: steps 1 and 2 of the resume.
   *
   * @param repositoryPath - the clone's working directory.
   * @param integratedBranch - the integrated branch, by name.
   * @param mergedTip - the merged review's tip.
   * @returns once the integrated branch contains the merged review; at once when it already does
   *   (an earlier resume stopped before closing the review). The custom-code baseline is not read
   *   here: it is the opening merge's parents, whatever the integrated tip is now.
   * @throws ConflictReviewNotResumableException when the integrated branch has commits the merged
   *   review lacks, so it cannot fast-forward.
   * @throws GitCommandFailedException when the integrated branch is checked out or moved meanwhile.
   */
  async resume(repositoryPath: string, integratedBranch: string, mergedTip: string): Promise<void> {
    const tip = await this.git.resolveRevision(repositoryPath, `refs/heads/${integratedBranch}`);
    if (await this.branches.isAncestor(repositoryPath, mergedTip, tip)) {
      return;
    }
    if (!(await this.branches.isAncestor(repositoryPath, tip, mergedTip))) {
      throw new ConflictReviewNotResumableException(
        repositoryPath,
        `'${integratedBranch}' has commits the merged review lacks; merge '${integratedBranch}' ` +
          `into '${integratedConflictBranch}' first`,
      );
    }
    await this.branches.updateBranches(repositoryPath, [
      { branch: integratedBranch, expectedTip: tip, target: mergedTip },
    ]);
  }

  /**
   * Deletes the local conflict branches, each only from the tip that was read.
   *
   * @param repositoryPath - the clone's working directory.
   * @param state - the review, with its local branches.
   * @returns once neither exists locally.
   * @throws GitCommandFailedException when one is checked out or moved: neither is deleted.
   */
  async closeLocally(repositoryPath: string, state: IConflictReviewState): Promise<void> {
    if (state.localBranches.length > 0) {
      await this.branches.updateBranches(
        repositoryPath,
        state.localBranches.map(({ branch, tip }) => ({ branch, expectedTip: tip, target: null })),
      );
    }
  }

  /**
   * Deletes the conflict branches `origin` has, each only from the tip that was read: a branch the
   * remote has moved since (a newer review, or commits pushed onto it) is left alone.
   *
   * @param repositoryPath - the clone's working directory.
   * @param state - the review, with the branches `origin` has and their tips as read.
   * @returns once each is deleted, or found moved or already gone.
   * @throws GitCommandFailedException when the remote refuses, or moves a branch during the delete.
   */
  closeOnRemote(repositoryPath: string, state: IConflictReviewState): Promise<void> {
    return this.branches.deleteRemoteBranches(
      repositoryPath,
      productionRemote,
      state.remoteBranches,
    );
  }

  /**
   * Finds each conflict branch under a ref prefix.
   *
   * @param repositoryPath - the clone's working directory.
   * @param prefix - `refs/heads` or `refs/remotes/origin`.
   * @returns the branches that exist there, with their tips, in {@link conflictBranches} order.
   */
  private async findTips(repositoryPath: string, prefix: string): Promise<IBranchTip[]> {
    const tips = await Promise.all(
      conflictBranches.map((branch) =>
        this.branches.findTip(repositoryPath, `${prefix}/${branch}`),
      ),
    );
    return conflictBranches.flatMap((branch, index) => {
      const tip = tips[index] ?? null;
      return tip === null ? [] : [{ branch, tip }];
    });
  }

  /**
   * Finds the review tip, local first, that contains the conflicting commit.
   *
   * @param repositoryPath - the clone's working directory.
   * @param reviewTips - the local and the remote-tracking `integrated--merge-conflict` tips.
   * @param conflictingCommit - the generated commit the review resolves.
   * @returns that tip, or `null` while the review is unmerged.
   */
  private async findMergedTip(
    repositoryPath: string,
    reviewTips: readonly string[],
    conflictingCommit: string,
  ): Promise<string | null> {
    for (const tip of reviewTips) {
      if (await this.branches.isAncestor(repositoryPath, conflictingCommit, tip)) {
        return tip;
      }
    }
    return null;
  }

  /**
   * Writes the review request's body: what conflicted and how to resolve it locally.
   *
   * @param integratedBranch - the integrated branch, by name.
   * @param conflict - the conflicting commit and the unmerged paths.
   * @returns the body, in Markdown.
   */
  private describeLocalRoute(integratedBranch: string, conflict: IIntegrationConflict): string {
    return [
      `Generated commit ${conflict.conflictingCommit} conflicts with custom code on ` +
        `'${integratedBranch}' in:`,
      '',
      ...conflict.conflictingPaths.map((path) => `- \`${path}\``),
      '',
      `'${integratedConflictBranch}' is '${integratedBranch}' with the previous generated commit ` +
        'merged in, so this request shows only the conflict. Merge it with a merge commit, here or ' +
        'locally (after `git fetch` when the branches are on a remote):',
      '',
      `    git switch ${integratedConflictBranch}`,
      `    git merge ${generatedConflictBranch}`,
      '    # resolve the conflicts, commit, and push the branch back if it came from a remote',
      '    git switch --detach',
      '',
      this.describeResumeStep(),
    ].join('\n');
  }

  /**
   * Says how integration resumes once the review merges.
   *
   * @returns one sentence.
   */
  private describeResumeStep(): string {
    return (
      `Merge '${generatedConflictBranch}' into '${integratedConflictBranch}', then run ` +
      "'stainlex build --integrate --resume' (the next build resumes too): it fast-forwards the " +
      'integrated branch to the merge, deletes both branches and integrates the queued generated ' +
      'commits in order.'
    );
  }
}
