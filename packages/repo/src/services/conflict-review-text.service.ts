import {
  generatedConflictBranch,
  integratedConflictBranch,
} from '../constants/conflict-review.constant.js';
import { productionRemote } from '../constants/generated-commit.constant.js';
import type { IIntegrationConflict } from '../interfaces/i-integration-conflict.js';

/**
 * The conflict review's words (F37 merge chain, step 4): the review request's title and body, and
 * the resume step every review diagnostic names as its fix. A post-merge vetting review (570-V) is
 * worded as a clean merge that names the files the type check flagged.
 */
export class ConflictReviewTextService {
  /**
   * Writes the review request's body: what conflicted and how to resolve it locally.
   *
   * @param integratedBranch - the integrated branch, by name.
   * @param conflict - the conflicting commit and the unmerged paths.
   * @returns the body, in Markdown.
   */
  describeLocalRoute(integratedBranch: string, conflict: IIntegrationConflict): string {
    if (conflict.isMergeVetFailure) {
      return this.describeVetRoute(integratedBranch, conflict);
    }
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
   * Writes the review request's title.
   *
   * @param conflict - the conflicting commit, and whether it failed post-merge vetting.
   * @returns the title.
   */
  describeTitle(conflict: IIntegrationConflict): string {
    const commit = conflict.conflictingCommit.slice(0, 12);
    return conflict.isMergeVetFailure
      ? `Make custom code compile against generated commit ${commit}`
      : `Resolve a conflict between generated commit ${commit} and custom code`;
  }

  /**
   * Writes the body of a post-merge vetting review: the merge is clean, the type check flagged
   * these files, and the fix goes on the review's base branch, custom code included.
   *
   * @param integratedBranch - the integrated branch, by name.
   * @param conflict - the commit and the files the type check flagged.
   * @returns the body, in Markdown.
   */
  private describeVetRoute(integratedBranch: string, conflict: IIntegrationConflict): string {
    return [
      `Generated commit ${conflict.conflictingCommit} merges cleanly onto '${integratedBranch}', ` +
        'but the merged code fails the type check (post-merge vetting). The check flagged:',
      '',
      ...conflict.conflictingPaths.map((path) => `- \`${path}\``),
      '',
      'There is nothing to resolve in the merge itself. Fix the flagged files, custom code ' +
        `included, on '${integratedConflictBranch}' (after \`git fetch\` when the branches are on a ` +
        'remote), then merge this request with a merge commit:',
      '',
      `    git switch ${integratedConflictBranch}`,
      `    git merge ${generatedConflictBranch}`,
      '    # fix the flagged files, commit, and push the branch back if it came from a remote',
      '    git switch --detach',
      '',
      'The next build type-checks the merged result before it moves the integrated branch, and ' +
        'accepts what the fix changed in files only custom code has.',
      '',
      this.describeResumeStep(),
    ].join('\n');
  }

  /**
   * Says how integration resumes once the review merges.
   *
   * @returns one sentence.
   */
  describeResumeStep(): string {
    return (
      `Merge '${generatedConflictBranch}' into '${integratedConflictBranch}', then run ` +
      "'stainlex build --integrate --resume' (the next build resumes too): it fast-forwards the " +
      'integrated branch to the merge and integrates the queued generated commits in order. With ' +
      `'--push' it also deletes both branches, on '${productionRemote}' and here, which closes ` +
      'the review.'
    );
  }
}
