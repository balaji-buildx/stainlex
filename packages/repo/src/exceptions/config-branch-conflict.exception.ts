import { DomainException } from '@stainlex/diagnostics';

import {
  codegenBranchPrefix,
  configBranchTrailerKey,
} from '../constants/config-branch.constant.js';
import { generatedCommitTrailerKey } from '../constants/generated-commit.constant.js';
import { ConfigBranchStep } from '../enums/config-branch-step.enum.js';
import type { IConfigBranchConflict } from '../interfaces/i-config-branch-conflict.js';

/**
 * Says what moved before a `codegen/<B>` pick conflicted or failed post-merge vetting, and how to
 * go on by hand.
 *
 * @param conflict - the conflict.
 * @returns the sentences after the conflict itself.
 */
function describePickConflict(conflict: IConfigBranchConflict): string {
  const { configBranch, destination, conflictingCommit, landedCommits } = conflict;
  const lastLanded = landedCommits.at(-1);
  const advanced = conflict.isConfigBranchAdvanced
    ? `, and '${configBranch}' was fast-forwarded with them`
    : `; '${configBranch}' was not moved`;
  const moved =
    lastLanded === undefined
      ? 'Nothing moved.'
      : `The ${landedCommits.length} commit(s) before it landed on '${destination}' (up to ` +
        `${lastLanded}) and passed the custom-code invariant${advanced}.`;
  const fix = conflict.isMergeVetFailure
    ? 'fix the flagged files, custom code included'
    : 'resolve';
  return (
    `${moved} Phase 2 opens no conflict review for a config branch (ON-61). To go on by hand, ` +
    `cherry-pick ${conflictingCommit} onto '${destination}' in a separate worktree, ${fix}, ` +
    `commit with --trailer '${generatedCommitTrailerKey}: ${conflictingCommit}', move ` +
    `'${destination}' to that commit, remove that worktree (git worktree remove) or detach it, ` +
    'and build again; the custom-code invariant does not check that resolution.'
  );
}

/**
 * Says how to copy a config branch's own custom code by hand.
 *
 * @param conflict - the conflict.
 * @returns the sentences after the conflict itself.
 */
function describeCopyConflict(conflict: IConfigBranchConflict): string {
  const { configBranch, destination, conflictingCommit, copyBase } = conflict;
  const fix = conflict.isMergeVetFailure
    ? 'fix the flagged files, custom code included'
    : 'resolve';
  return (
    `'${destination}' has not moved. Phase 2 opens no conflict review for a config branch ` +
    `(ON-61). To copy the code by hand, run 'git diff --binary ${copyBase ?? ''} ` +
    `${conflictingCommit} | git apply --3way' on a branch made from '${destination}', ${fix}, ` +
    `commit with --trailer '${configBranchTrailerKey}: ${configBranch} ${conflictingCommit}', ` +
    `and fast-forward '${destination}' to it. ` +
    `Never merge '${configBranch}' itself: that brings '${codegenBranchPrefix}${configBranch}' ` +
    `output into '${destination}'.`
  );
}

/**
 * Raised when carrying a config branch's commits conflicts (F37 branch table; ON-61): a
 * `codegen/<B>` commit onto `integrated/<B>`, or `<B>`'s own custom code onto its parent. A pick
 * that merges cleanly but fails post-merge vetting (`Repo/MergeVetFailed`, 569-W) is refused the
 * same way, naming the files the type check flagged.
 *
 * @remarks
 * Stainlex-own, UNCONFIRMED against Stainless. In phase 2 a config branch opens no conflict review
 * (ON-61): task 564's review is fixed to `generated`, `next` and its own two branches. The commit
 * that conflicted did not land. For a pick, the commits before it in the same run may have landed
 * and passed the custom-code invariant, and the message says exactly which. The manual route never
 * merges `<B>` into the parent, and a hand-made commit carries the trailer that tells stainlex it
 * is done, so the next build or merge does not redo it. Exit `1`: a repository state the user
 * resolves by hand.
 */
export class ConfigBranchConflictException extends DomainException {
  readonly code = 'configBranchConflict';

  readonly exitCode = 1;

  /** The repo-relative paths git left unmerged, or the files the type check flagged. */
  readonly conflictingPaths: readonly string[];

  /**
   * @param repositoryPath - the SDK repository.
   * @param conflict - the step, the branches, the paths and what moved before the conflict.
   */
  constructor(
    readonly repositoryPath: string,
    conflict: IConfigBranchConflict,
  ) {
    const isPick = conflict.step === ConfigBranchStep.integrate;
    const what = isPick
      ? `Picking generated commit ${conflict.conflictingCommit} from ` +
        `'${codegenBranchPrefix}${conflict.configBranch}'`
      : `Copying the custom code of '${conflict.configBranch}' (${conflict.conflictingCommit})`;
    const remedy = isPick ? describePickConflict(conflict) : describeCopyConflict(conflict);
    const failure = conflict.isMergeVetFailure
      ? 'merges cleanly but fails the type check in'
      : 'conflicts in';
    super(
      `${what} onto '${conflict.destination}' in ${repositoryPath} ${failure} ` +
        `${conflict.conflictingPaths.join(', ')}; that commit did not land. ${remedy}`,
      [repositoryPath],
    );
    this.conflictingPaths = conflict.conflictingPaths;
  }
}
