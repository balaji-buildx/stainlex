import { generatedCommitTrailerKey } from '../constants/generated-commit.constant.js';
import { IntegrationBaseNotFoundException } from '../exceptions/integration-base-not-found.exception.js';
import type { ICherryPickOutcome } from '../interfaces/i-cherry-pick-outcome.js';
import type { GitRepositoryService } from './git-repository.service.js';

/**
 * Carries generated commits onto the integrated branch, where custom code lives (F37's merge
 * chain, step 2), and tells which generated commits still wait to be carried.
 *
 * @remarks
 * The integrated branch is `next`, or `main` before a first release; the caller names it. Each
 * integrated commit carries `Stainlex-Generated-Commit: <sha>`, and the queue is read from that
 * trailer alone, never from patch-ids, because a resolved conflict changes the patch (M6 design
 * §3.2.4). A conflict is reported, never resolved here: the AST merge (task 560) and the conflict
 * PR (task 564) are the next steps.
 */
export class MergeChainService {
  /**
   * @param git - reads the branches and makes the cherry-pick.
   */
  constructor(private readonly git: GitRepositoryService) {}

  /**
   * Cherry-picks one generated commit onto the integrated branch with git's own 3-way merge and
   * rerere.
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param integratedBranch - the branch that receives it, by name (`next` or `main`).
   * @param generatedCommit - the generated commit, by any revision git accepts.
   * @returns the integrated commit, carrying the generated commit's trailers and
   *   `Stainlex-Generated-Commit: <its full hash>`; or, on a conflict, a `null` commit and the
   *   conflicting paths, with the integrated branch not moved.
   * @throws RevisionNotFoundException when either revision is not in the repository.
   * @throws GitCommandFailedException when the integrated branch is checked out, or git fails for
   *   a reason other than a conflict.
   */
  async integrate(
    repositoryPath: string,
    integratedBranch: string,
    generatedCommit: string,
  ): Promise<ICherryPickOutcome> {
    const commit = await this.git.resolveRevision(repositoryPath, generatedCommit);
    return this.git.cherryPick(repositoryPath, integratedBranch, commit, {
      key: generatedCommitTrailerKey,
      value: commit,
    });
  }

  /**
   * Lists the generated commits the integrated branch does not carry yet, in the order they apply.
   *
   * @param repositoryPath - the SDK repository's working directory.
   * @param integratedBranch - the integrated branch, by name.
   * @param generatedBranch - the generated branch, by name.
   * @returns every commit on the generated branch's first-parent chain after the one named by the
   *   newest `Stainlex-Generated-Commit` on the integrated branch's first-parent chain, oldest first.
   * @throws IntegrationBaseNotFoundException when no first-parent commit of the integrated branch
   *   carries the trailer (a stainlex choice, UNCONFIRMED: the whole generated history is never
   *   replayed on a guess).
   * @throws RevisionNotFoundException when a branch, or the commit the trailer names, is missing.
   * @throws GitCommandFailedException when git cannot run or the queue is too long to list whole.
   */
  async listQueue(
    repositoryPath: string,
    integratedBranch: string,
    generatedBranch: string,
  ): Promise<readonly string[]> {
    const lastIntegrated = await this.git.findNewestTrailerValue(
      repositoryPath,
      `refs/heads/${integratedBranch}`,
      generatedCommitTrailerKey,
    );
    if (lastIntegrated === null) {
      throw new IntegrationBaseNotFoundException(repositoryPath, integratedBranch);
    }
    return this.git.listCommitsAfter(
      repositoryPath,
      `refs/heads/${generatedBranch}`,
      lastIntegrated,
    );
  }
}
