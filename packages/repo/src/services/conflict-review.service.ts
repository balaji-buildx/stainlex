import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';

import {
  conflictingPathTrailerKey,
  conflictMergeText,
  generatedConflictBranch,
  integratedConflictBranch,
  reviewBaselineRef,
} from '../constants/conflict-review.constant.js';
import {
  generatedBranch,
  generatedCommitTrailerKey,
  productionRemote,
} from '../constants/generated-commit.constant.js';
import { ConflictReviewMismatchException } from '../exceptions/conflict-review-mismatch.exception.js';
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
   *   while unmerged), and where its branches exist; or `null` when there is no review. The review
   *   is identified by its opening merge (ON-44): the local and remote-tracking base branches are
   *   used together only when both lead back to the same one. It counts as merged once a base tip
   *   contains the conflicting commit and every tip of `generated--merge-conflict`, so commits
   *   pushed onto the review's head after it merged keep it open.
   * @throws ConflictReviewMismatchException when the local and remote base branches lead back to
   *   different opening merges.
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
    const openingMerges = await Promise.all(
      reviewTips.map((tip) => this.readOpeningMerge(repositoryPath, tip)),
    );
    const [openingMerge, otherOpeningMerge] = openingMerges;
    if (openingMerge === undefined) {
      return null;
    }
    if (otherOpeningMerge !== undefined && otherOpeningMerge !== openingMerge) {
      throw new ConflictReviewMismatchException(repositoryPath, openingMerge, otherOpeningMerge);
    }
    const trailers = await this.git.history.readTrailers(repositoryPath, openingMerge);
    const valuesOf = (key: string): string[] =>
      trailers.filter((trailer) => trailer.key === key).map(({ value }) => value);
    const [conflictingCommit = ''] = valuesOf(generatedCommitTrailerKey);
    const reviewHeads = [...localBranches, ...remoteBranches]
      .filter(({ branch }) => branch === generatedConflictBranch)
      .map(({ tip }) => tip);
    return {
      openingMerge,
      conflictingCommit,
      conflictingPaths: valuesOf(conflictingPathTrailerKey),
      mergedTip: await this.findMergedTip(repositoryPath, reviewTips, [
        conflictingCommit,
        ...reviewHeads,
      ]),
      localBranches,
      remoteBranches,
    };
  }

  /**
   * Brings the review branches' remote-tracking refs up to `origin`'s own tips, before they are
   * read under `--push` (ON-44): a review branch `origin` has moved is fetched, fast-forward only,
   * so a newer resolution is used and a different review is refused by {@link readState}; one
   * `origin` no longer has loses its stale tracking ref.
   *
   * @param repositoryPath - the clone's working directory.
   * @returns once the tracking refs match `origin`.
   * @throws GitCommandFailedException when git cannot run or `origin` rewound a review branch.
   */
  async syncRemote(repositoryPath: string): Promise<void> {
    const tracked = await this.findTips(repositoryPath, `refs/remotes/${productionRemote}`);
    if (tracked.length > 0) {
      await this.branches.syncRemoteTrackingBranches(repositoryPath, productionRemote, tracked);
    }
  }

  /**
   * Lists the review branches that exist locally with commits `origin` lacks: no remote-tracking
   * ref, or one the local tip descends from (compared by commit, not by name).
   *
   * @param repositoryPath - the clone's working directory.
   * @param state - the review, with its local and remote tips.
   * @returns the branch names to push, fast-forward only.
   */
  async listUnpublishedBranches(
    repositoryPath: string,
    state: IConflictReviewState,
  ): Promise<string[]> {
    const unpublished: string[] = [];
    for (const { branch, tip } of state.localBranches) {
      const remote = state.remoteBranches.find((candidate) => candidate.branch === branch);
      const isAhead =
        remote === undefined ||
        (remote.tip !== tip && (await this.branches.isAncestor(repositoryPath, remote.tip, tip)));
      if (isAhead) {
        unpublished.push(branch);
      }
    }
    return unpublished;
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
   * Fast-forwards the integrated branch to the merged review (steps 1 and 2 of the resume), first
   * recording its tip in {@link reviewBaselineRef} in the same ref transaction (ON-44).
   *
   * @param repositoryPath - the clone's working directory.
   * @param integratedBranch - the integrated branch, by name.
   * @param review - the merged review.
   * @param mergedTip - the merged review's tip.
   * @returns the custom-code baseline: the integrated tip just before the fast-forward, so custom
   *   commits that reached it while the review was open count as accepted. When the integrated
   *   branch already contains the merged review (an earlier run stopped before closing it), the tip
   *   that run recorded. A Fatal resets the integrated branch here and never further back.
   * @throws ConflictReviewNotResumableException when the merged review does not contain the
   *   integrated tip (merge the integrated branch into it first), or the integrated branch already
   *   contains it but no valid baseline was recorded.
   * @throws GitCommandFailedException when the integrated branch is checked out or moved meanwhile.
   */
  async resume(
    repositoryPath: string,
    integratedBranch: string,
    review: IConflictReviewState,
    mergedTip: string,
  ): Promise<string> {
    const tip = await this.git.resolveRevision(repositoryPath, `refs/heads/${integratedBranch}`);
    const recorded = await this.branches.findTip(repositoryPath, reviewBaselineRef);
    if (await this.branches.isAncestor(repositoryPath, mergedTip, tip)) {
      return this.requireRecordedBaseline(repositoryPath, review, mergedTip, recorded);
    }
    if (!(await this.branches.isAncestor(repositoryPath, tip, mergedTip))) {
      throw new ConflictReviewNotResumableException(
        repositoryPath,
        `'${integratedBranch}' has commits the merged review lacks; merge '${integratedBranch}' ` +
          `into '${integratedConflictBranch}' first`,
      );
    }
    await this.branches.updateBranches(repositoryPath, [
      { branch: reviewBaselineRef, expectedTip: recorded, target: tip },
      { branch: integratedBranch, expectedTip: tip, target: mergedTip },
    ]);
    return tip;
  }

  /**
   * Deletes the local conflict branches, each only from the tip that was read, and the recorded
   * baseline, in one transaction.
   *
   * @param repositoryPath - the clone's working directory.
   * @param state - the review, with its local branches.
   * @returns once neither exists locally.
   * @throws GitCommandFailedException when one is checked out or moved: neither is deleted.
   */
  async closeLocally(repositoryPath: string, state: IConflictReviewState): Promise<void> {
    const recorded = await this.branches.findTip(repositoryPath, reviewBaselineRef);
    const deletions = [
      ...state.localBranches,
      ...(recorded === null ? [] : [{ branch: reviewBaselineRef, tip: recorded }]),
    ].map(({ branch, tip }) => ({ branch, expectedTip: tip, target: null }));
    if (deletions.length > 0) {
      await this.branches.updateBranches(repositoryPath, deletions);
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
   * Finds the review base tip, local first, that contains every commit the review must have merged.
   *
   * @param repositoryPath - the clone's working directory.
   * @param reviewTips - the local and the remote-tracking `integrated--merge-conflict` tips.
   * @param required - the conflicting commit and the review head's tips.
   * @returns that tip, or `null` while the review is unmerged.
   */
  private async findMergedTip(
    repositoryPath: string,
    reviewTips: readonly string[],
    required: readonly string[],
  ): Promise<string | null> {
    for (const tip of reviewTips) {
      const contained = await Promise.all(
        required.map((commit) => this.branches.isAncestor(repositoryPath, commit, tip)),
      );
      if (contained.every(Boolean)) {
        return tip;
      }
    }
    return null;
  }

  /**
   * Reads the opening merge a review base tip leads back to.
   *
   * @param repositoryPath - the clone's working directory.
   * @param tip - a local or remote-tracking `integrated--merge-conflict` tip.
   * @returns the newest commit on its first-parent chain that carries `Stainlex-Generated-Commit`.
   * @throws ConflictReviewNotResumableException when there is none: the branch is not a review.
   */
  private async readOpeningMerge(repositoryPath: string, tip: string): Promise<string> {
    const openingMerge = await this.git.history.findNewestTrailerCommit(
      repositoryPath,
      tip,
      generatedCommitTrailerKey,
    );
    if (openingMerge === null) {
      throw new ConflictReviewNotResumableException(
        repositoryPath,
        `a branch named '${integratedConflictBranch}' exists but holds no merge that stainlex ` +
          'made, so it is not a conflict review; rename or delete that branch',
      );
    }
    return openingMerge;
  }

  /**
   * Returns the baseline an interrupted resume recorded, once the integrated branch already
   * contains the merged review.
   *
   * @param repositoryPath - the clone's working directory.
   * @param review - the merged review.
   * @param mergedTip - the merged review's tip.
   * @param recorded - the commit {@link reviewBaselineRef} holds, or `null`.
   * @returns the recorded tip, when it lies between the review's opening and its merged tip.
   * @throws ConflictReviewNotResumableException when there is no such record: the baseline is never
   *   guessed (ON-44).
   */
  private async requireRecordedBaseline(
    repositoryPath: string,
    review: IConflictReviewState,
    mergedTip: string,
    recorded: string | null,
  ): Promise<string> {
    const openedOn = await this.git.resolveRevision(repositoryPath, `${review.openingMerge}^1`);
    const isRecordValid =
      recorded !== null &&
      (await this.branches.isAncestor(repositoryPath, openedOn, recorded)) &&
      (await this.branches.isAncestor(repositoryPath, recorded, mergedTip));
    if (recorded === null || !isRecordValid) {
      throw new ConflictReviewNotResumableException(
        repositoryPath,
        `the integrated branch already contains the merged review, but '${reviewBaselineRef}' ` +
          'records no tip to check its custom code against; reset the integrated branch to before ' +
          'the merge and run again',
      );
    }
    return recorded;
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
