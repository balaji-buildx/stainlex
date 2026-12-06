import { generatedCommitTrailerKey } from '../constants/generated-commit.constant.js';
import { MergeVetVerdict } from '../enums/merge-vet-verdict.enum.js';
import { IntegrationBaseNotFoundException } from '../exceptions/integration-base-not-found.exception.js';
import type { ICherryPickOutcome } from '../interfaces/i-cherry-pick-outcome.js';
import type { IGeneratedQueue } from '../interfaces/i-generated-queue.js';
import type { IPickVetScope } from '../interfaces/i-pick-vet-scope.js';
import type { IQueuePickOptions } from '../interfaces/i-queue-pick-options.js';
import type { IQueuePickOutcome } from '../interfaces/i-queue-pick-outcome.js';
import type { IQueuePickVetting } from '../interfaces/i-queue-pick-vetting.js';
import type { IQueueRun } from '../interfaces/i-queue-run.js';
import type { GitRepositoryService } from './git-repository.service.js';
import { MergeVetComparisonService } from './merge-vet-comparison.service.js';
import { PickVetService } from './pick-vet.service.js';

/**
 * Carries generated commits onto the integrated branch, where custom code lives (F37's merge
 * chain, step 2), and tells which generated commits still wait to be carried.
 *
 * @remarks
 * The integrated branch is `next`, or `main` before a first release; the caller names it. Each
 * integrated commit carries `Stainlex-Generated-Commit: <sha>`, and the queue is read from that
 * trailer alone, never from patch-ids, because a resolved conflict changes the patch (M6 design
 * §3.2.4). A conflict is settled by the resolver the caller passes (the AST merge, tasks 560–561),
 * or else reported for the conflict PR (task 564).
 */
export class MergeChainService {
  /** Judges a merged tree that fails the type check (post-merge vetting, 570-V). */
  readonly vetting: PickVetService;

  /**
   * @param git - reads the branches and makes the cherry-pick.
   */
  constructor(private readonly git: GitRepositoryService) {
    this.vetting = new PickVetService(git, new MergeVetComparisonService());
  }

  /**
   * Cherry-picks one generated commit onto the integrated branch with git's own 3-way merge; a
   * conflict the resolver does not settle whole is reported for review (no recorded resolution is
   * replayed: ON-59).
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param integratedBranch - the branch that receives it, by name (`next` or `main`).
   * @param generatedCommit - the generated commit, by any revision git accepts.
   * @param options - the resolver that settles the unmerged files, all or none (`null` reports
   *   every conflict), and the type check the merged pick must pass before it lands (`null` lands
   *   it); `onPicked` is the queue's, not read here. None by default.
   * @returns the integrated commit, carrying the generated commit's trailers and
   *   `Stainlex-Generated-Commit: <its full hash>`, and the paths the resolver settled; or, on a
   *   conflict or a failed vetting, a `null` commit and the paths for review, with the integrated
   *   branch not moved.
   * @throws RevisionNotFoundException when either revision is not in the repository.
   * @throws GitCommandFailedException when the integrated branch is checked out, or git fails for
   *   a reason other than a conflict.
   * @throws DomainException when the vetting's type check cannot run at all.
   */
  async integrate(
    repositoryPath: string,
    integratedBranch: string,
    generatedCommit: string,
    options: IQueuePickOptions = { onPicked: null, resolution: null, vetting: null },
  ): Promise<ICherryPickOutcome> {
    const commit = await this.git.resolveRevision(repositoryPath, generatedCommit);
    const scope: IPickVetScope = { repositoryPath, integratedBranch, generatedCommit: commit };
    const { vetting } = options;
    return this.git.cherryPick(repositoryPath, integratedBranch, {
      commit,
      trailer: { key: generatedCommitTrailerKey, value: commit },
      resolver: options.resolution?.resolver ?? null,
      vetter: vetting === null ? null : { vet: (picked) => this.vetPick(vetting, scope, picked) },
    });
  }

  /**
   * Vets a merged pick before it lands (F37 post-merge vetting, M6b task 570-V): a clean git merge,
   * or the AST merge, can leave custom code that no longer compiles. {@link vetting} judges it.
   *
   * @param vetting - the target's type check, the collector and the run's log.
   * @param scope - the repository, the integrated branch and the generated commit.
   * @param picked - the committed pick, not yet on the branch; its first parent is the tip.
   * @returns `null` when the pick lands (it passed, or it landed unvetted and was logged for the
   *   run's Warning); otherwise the flagged files, after `Repo/MergeVetFailed` was raised.
   */
  private async vetPick(
    vetting: IQueuePickVetting,
    scope: IPickVetScope,
    picked: string,
  ): Promise<readonly string[] | null> {
    const judgement = await this.vetting.judge(vetting, scope, picked, `${picked}^`);
    if (judgement.verdict === MergeVetVerdict.failed) {
      vetting.collector.add(this.vetting.describeFailure(vetting, scope, judgement, false));
      return judgement.merged.flaggedPaths;
    }
    if (judgement.verdict !== MergeVetVerdict.passed) {
      this.vetting.recordLanded(vetting.log, judgement, scope.generatedCommit);
    }
    return null;
  }

  /**
   * Cherry-picks the queue onto the integrated branch in order, stopping at the first conflict.
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param integratedBranch - the branch that receives the commits, by name.
   * @param generatedBranch - the branch the queue is read from, by name.
   * @param options - what records each pick, what settles a conflict, what receives a landed
   *   pick's notes, and what vets each pick; none by default.
   * @returns the queue's base, the commits that landed, the generated commit the integrated branch
   *   carries afterwards, the conflict that stopped the queue (or `null` when every commit landed),
   *   and the paths the resolver settled. A conflict, or a pick that failed its vetting, moves
   *   nothing for its own commit; the commits before it have landed.
   * @throws IntegrationBaseNotFoundException when the queue has no base (ON-37).
   * @throws GitCommandFailedException when the integrated branch is checked out, or git fails.
   */
  async pickQueue(
    repositoryPath: string,
    integratedBranch: string,
    generatedBranch: string,
    options: IQueuePickOptions = { onPicked: null, resolution: null, vetting: null },
  ): Promise<IQueuePickOutcome> {
    const { base, commits } = await this.listQueue(
      repositoryPath,
      integratedBranch,
      generatedBranch,
    );
    try {
      return await this.pickEach({ repositoryPath, integratedBranch, base, commits }, options);
    } finally {
      if (options.vetting !== null) {
        this.vetting.reportLanded(options.vetting, options.vetting.log, integratedBranch);
      }
    }
  }

  /**
   * Sets the integrated branch back to a run's tip before it, after the run's queue threw (a type
   * check that cannot run, a missing toolchain): the picks that landed before the throw never escape
   * the custom-code invariant (570-V fix round 1). Guarded by the tip the branch has now; nothing
   * moves when it is already there.
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param integratedBranch - the integrated branch, by name.
   * @param startTip - its tip before the run.
   * @throws GitCommandFailedException when the branch is checked out or moved meanwhile.
   */
  async restoreTip(
    repositoryPath: string,
    integratedBranch: string,
    startTip: string,
  ): Promise<void> {
    const tip = await this.git.resolveRevision(repositoryPath, `refs/heads/${integratedBranch}`);
    if (tip !== startTip) {
      await this.git.resetBranches(repositoryPath, [
        { branch: integratedBranch, expectedTip: tip, target: startTip },
      ]);
    }
  }

  /**
   * Cherry-picks each queued commit in order, stopping at the first conflict or failed vetting.
   *
   * @param queue - the repository, the integrated branch, the queue's base and its commits.
   * @param options - what records, settles and vets each pick.
   * @returns how the queue ended, as {@link pickQueue} returns it.
   */
  private async pickEach(queue: IQueueRun, options: IQueuePickOptions): Promise<IQueuePickOutcome> {
    const { repositoryPath, integratedBranch, base, commits } = queue;
    const landed: string[] = [];
    const resolved = new Set<string>();
    for (const commit of commits) {
      const outcome = await this.integrate(repositoryPath, integratedBranch, commit, options);
      const newGenerated = landed.at(-1) ?? base;
      if (outcome.commit === null) {
        const conflict = {
          previousGenerated: newGenerated,
          conflictingCommit: commit,
          conflictingPaths: outcome.conflictingPaths,
          isMergeVetFailure: outcome.isVetRefused,
        };
        return { base, landed, newGenerated, conflict, resolvedPaths: [...resolved].sort() };
      }
      await this.recordLanded(outcome.commit, outcome, options);
      landed.push(commit);
      outcome.resolvedPaths.forEach((path) => resolved.add(path));
    }
    const newGenerated = landed.at(-1) ?? base;
    return { base, landed, newGenerated, conflict: null, resolvedPaths: [...resolved].sort() };
  }

  /**
   * Records a pick that landed: first the resolver's notes, now that the pick is on the branch, then
   * the `onPicked` hook, so a hook that fails never loses the notes of a pick that landed.
   *
   * @param integratedCommit - the commit the pick landed as.
   * @param outcome - the pick's outcome, with the notes.
   * @param options - what records the pick and receives the notes.
   */
  private async recordLanded(
    integratedCommit: string,
    outcome: ICherryPickOutcome,
    options: IQueuePickOptions,
  ): Promise<void> {
    for (const note of outcome.notes) {
      options.resolution?.collector.add(note);
    }
    await options.onPicked?.(integratedCommit);
  }

  /**
   * Lists the generated commits the integrated branch does not carry yet, in the order they apply.
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param integratedBranch - the integrated branch, by name.
   * @param generatedBranch - the generated branch, by name.
   * @returns the base, and every commit on the generated branch's first-parent chain after it,
   *   oldest first. The base is the commit named by the newest `Stainlex-Generated-Commit` on the integrated
   *   branch's first-parent chain; with no such trailer (a new SDK), it is
   *   `git merge-base <integrated> <generated>` (ON-37, a stainlex choice). A newest `--grep` hit
   *   whose line is not a real trailer reads as no trailer, so it also falls back to the merge base.
   * @throws IntegrationBaseNotFoundException when there is no trailer and the two branches share no
   *   history (ON-37).
   * @throws RevisionNotFoundException when a branch, or the commit the trailer names, is missing.
   * @throws GitCommandFailedException when git cannot run or the queue is too long to list whole.
   */
  async listQueue(
    repositoryPath: string,
    integratedBranch: string,
    generatedBranch: string,
  ): Promise<IGeneratedQueue> {
    const base = await this.findQueueBase(repositoryPath, integratedBranch, generatedBranch);
    const generatedRef = `refs/heads/${generatedBranch}`;
    const commits = await this.git.history.listCommitsAfter(repositoryPath, generatedRef, base);
    return { base, commits };
  }

  /**
   * Finds the generated commit the integrated branch carries now: the queue's base.
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param integratedBranch - the integrated branch, by name.
   * @param generatedBranch - the generated branch, by name.
   * @returns the commit named by the newest `Stainlex-Generated-Commit` on the integrated branch's
   *   first-parent chain, else `git merge-base <integrated> <generated>` (ON-37).
   * @throws IntegrationBaseNotFoundException when there is no trailer and the two branches share no
   *   history (ON-37).
   * @throws RevisionNotFoundException when a branch is missing.
   * @throws GitCommandFailedException when git cannot run.
   */
  async findQueueBase(
    repositoryPath: string,
    integratedBranch: string,
    generatedBranch: string,
  ): Promise<string> {
    const lastIntegrated = await this.git.history.findNewestTrailerValue(
      repositoryPath,
      `refs/heads/${integratedBranch}`,
      generatedCommitTrailerKey,
    );
    const base =
      lastIntegrated ??
      (await this.git.history.findMergeBase(
        repositoryPath,
        `refs/heads/${integratedBranch}`,
        `refs/heads/${generatedBranch}`,
      ));
    if (base === null) {
      throw new IntegrationBaseNotFoundException(repositoryPath, integratedBranch, generatedBranch);
    }
    return base;
  }
}
