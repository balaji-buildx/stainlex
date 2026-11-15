import { generatedCommitTrailerKey } from '../constants/generated-commit.constant.js';
import { IntegrationBaseNotFoundException } from '../exceptions/integration-base-not-found.exception.js';
import type { ICherryPickOutcome } from '../interfaces/i-cherry-pick-outcome.js';
import type { IConflictResolver } from '../interfaces/i-conflict-resolver.js';
import type { IGeneratedQueue } from '../interfaces/i-generated-queue.js';
import type { IQueuePickOptions } from '../interfaces/i-queue-pick-options.js';
import type { IQueuePickOutcome } from '../interfaces/i-queue-pick-outcome.js';
import type { GitRepositoryService } from './git-repository.service.js';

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
  /**
   * @param git - reads the branches and makes the cherry-pick.
   */
  constructor(private readonly git: GitRepositoryService) {}

  /**
   * Cherry-picks one generated commit onto the integrated branch with git's own 3-way merge; a
   * conflict the resolver does not settle whole is reported for review (no recorded resolution is
   * replayed: ON-59).
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param integratedBranch - the branch that receives it, by name (`next` or `main`).
   * @param generatedCommit - the generated commit, by any revision git accepts.
   * @param resolver - settles the unmerged files, all or none; `null` reports every conflict.
   * @returns the integrated commit, carrying the generated commit's trailers and
   *   `Stainlex-Generated-Commit: <its full hash>`, and the paths the resolver settled; or, on a
   *   conflict, a `null` commit and the conflicting paths, with the integrated branch not moved.
   * @throws RevisionNotFoundException when either revision is not in the repository.
   * @throws GitCommandFailedException when the integrated branch is checked out, or git fails for
   *   a reason other than a conflict.
   */
  async integrate(
    repositoryPath: string,
    integratedBranch: string,
    generatedCommit: string,
    resolver: IConflictResolver | null = null,
  ): Promise<ICherryPickOutcome> {
    const commit = await this.git.resolveRevision(repositoryPath, generatedCommit);
    return this.git.cherryPick(repositoryPath, integratedBranch, {
      commit,
      trailer: { key: generatedCommitTrailerKey, value: commit },
      resolver,
    });
  }

  /**
   * Cherry-picks the queue onto the integrated branch in order, stopping at the first conflict.
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param integratedBranch - the branch that receives the commits, by name.
   * @param generatedBranch - the branch the queue is read from, by name.
   * @param options - what records each pick, what settles a conflict, and what receives a landed
   *   pick's notes; none by default.
   * @returns the queue's base, the commits that landed, the generated commit the integrated branch
   *   carries afterwards, the conflict that stopped the queue (or `null` when every commit landed),
   *   and the paths the resolver settled. A conflict moves nothing for its own commit; the commits
   *   before it have landed.
   * @throws IntegrationBaseNotFoundException when the queue has no base (ON-37).
   * @throws GitCommandFailedException when the integrated branch is checked out, or git fails.
   */
  async pickQueue(
    repositoryPath: string,
    integratedBranch: string,
    generatedBranch: string,
    options: IQueuePickOptions = { onPicked: null, resolution: null },
  ): Promise<IQueuePickOutcome> {
    const { base, commits } = await this.listQueue(
      repositoryPath,
      integratedBranch,
      generatedBranch,
    );
    const landed: string[] = [];
    const resolved = new Set<string>();
    for (const commit of commits) {
      const outcome = await this.integrate(
        repositoryPath,
        integratedBranch,
        commit,
        options.resolution?.resolver ?? null,
      );
      const newGenerated = landed.at(-1) ?? base;
      if (outcome.commit === null) {
        const { conflictingPaths } = outcome;
        const conflict = {
          previousGenerated: newGenerated,
          conflictingCommit: commit,
          conflictingPaths,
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
