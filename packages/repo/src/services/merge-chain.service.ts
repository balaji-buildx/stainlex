import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

import { generatedCommitTrailerKey } from '../constants/generated-commit.constant.js';
import { IntegrationBaseNotFoundException } from '../exceptions/integration-base-not-found.exception.js';
import type { ICherryPickOutcome } from '../interfaces/i-cherry-pick-outcome.js';
import type { IGeneratedQueue } from '../interfaces/i-generated-queue.js';
import type { IIntegratedTreeCheckOutcome } from '../interfaces/i-integrated-tree-check-outcome.js';
import type { IPickVetScope } from '../interfaces/i-pick-vet-scope.js';
import type { IQueuePickOptions } from '../interfaces/i-queue-pick-options.js';
import type { IQueuePickOutcome } from '../interfaces/i-queue-pick-outcome.js';
import type { IQueuePickVetting } from '../interfaces/i-queue-pick-vetting.js';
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
   * or the AST merge, can leave custom code that no longer compiles.
   *
   * @param vetting - the target's type check and the collector.
   * @param scope - the repository, the integrated branch and the generated commit.
   * @param picked - the committed pick, not yet on the branch.
   * @returns whether the pick may land.
   * @remarks
   * The merged tree is checked first. Only when it fails is the generated commit's own tree checked,
   * so the verdict is the merge's alone, whatever the machine lacks (P3):
   * - the generated tree passes: the merge broke the build. `Repo/MergeVetFailed` (Warning), and
   *   the pick goes to review as a conflict does, never pushed (P5);
   * - it fails too: the check cannot tell the merge's errors from the output's or the machine's
   *   (an SDK whose dependencies are not installed). `Repo/MergeVetInconclusive` (Warning), and the
   *   pick lands, as it would with no vetting: the warning says so, so nothing lands silently.
   *
   * Both trees are written outside the user's checkout and removed afterwards.
   */
  private async vetPick(
    vetting: IQueuePickVetting,
    scope: IPickVetScope,
    picked: string,
  ): Promise<boolean> {
    const merged = await this.checkRevision(vetting, scope.repositoryPath, picked);
    if (merged.isPassed) {
      return true;
    }
    const generated = await this.checkRevision(
      vetting,
      scope.repositoryPath,
      scope.generatedCommit,
    );
    vetting.collector.add(this.describeVetFailure(vetting, scope, merged, generated.isPassed));
    return !generated.isPassed;
  }

  /**
   * Type-checks one commit's tree, written to a scratch directory that is removed afterwards.
   *
   * @param vetting - the target's type check.
   * @param repositoryPath - the SDK repository's working directory.
   * @param revision - the commit whose tree is checked.
   * @returns how the check ended.
   */
  private async checkRevision(
    vetting: IQueuePickVetting,
    repositoryPath: string,
    revision: string,
  ): Promise<IIntegratedTreeCheckOutcome> {
    const treeDirectory = await mkdtemp(join(tmpdir(), 'stainlex-merge-vet-'));
    try {
      await this.git.archiveRevision(repositoryPath, revision, treeDirectory);
      return await vetting.check.check({ target: vetting.target, treeDirectory });
    } finally {
      await rm(treeDirectory, { recursive: true, force: true });
    }
  }

  /**
   * Builds the diagnostic of a merged tree that failed the type check.
   *
   * @param vetting - the target.
   * @param scope - the integrated branch and the generated commit.
   * @param merged - the merged tree's check, whose command and output the message quotes.
   * @param isMergeBroken - whether the generated tree alone passed, so the merge broke the build.
   * @returns `Repo/MergeVetFailed` when it did, else `Repo/MergeVetInconclusive`; both Warnings.
   */
  private describeVetFailure(
    vetting: IQueuePickVetting,
    scope: IPickVetScope,
    merged: IIntegratedTreeCheckOutcome,
    isMergeBroken: boolean,
  ): IDiagnostic {
    const { generatedCommit, integratedBranch } = scope;
    const failure =
      `Generated commit ${generatedCommit} merges onto '${integratedBranch}', but the merged ` +
      `${vetting.target} code fails its type check (${merged.command})`;
    const verdict = isMergeBroken
      ? '; the generated code alone passes it, so custom code no longer compiles against it, ' +
        'and the commit goes to a conflict review instead of landing.'
      : '; the generated code alone fails it too, so the merge cannot be vetted here, and the ' +
        'commit lands unvetted.';
    return {
      code: isMergeBroken ? 'Repo/MergeVetFailed' : 'Repo/MergeVetInconclusive',
      severity: DiagnosticSeverity.warning,
      message: `${failure}${verdict}\n${merged.outputExcerpt}`.trimEnd(),
      location: { spec: null, config: null, surface: null },
      target: vetting.target,
      fix: isMergeBroken
        ? 'Make the custom code compile against the new generated code in the review, then merge it.'
        : `Run the ${vetting.target} type check on '${integratedBranch}' with the SDK's dependencies installed.`,
    };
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
    const landed: string[] = [];
    const resolved = new Set<string>();
    for (const commit of commits) {
      const outcome = await this.integrate(repositoryPath, integratedBranch, commit, options);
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
