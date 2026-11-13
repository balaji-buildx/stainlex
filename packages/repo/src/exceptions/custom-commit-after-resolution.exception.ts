import { DomainException } from '@stainlex/diagnostics';

import {
  generatedConflictBranch,
  integratedConflictBranch,
} from '../constants/conflict-review.constant.js';
import { productionRemote } from '../constants/generated-commit.constant.js';

/**
 * Raised when the integrated branch holds commits after a conflict review's resolution that
 * stainlex did not pick, while the resolution's custom code is still unchecked (ON-45): an earlier
 * run stopped between fast-forwarding to the resolution and checking it, and someone committed on
 * the integrated branch since. A commit is the build's own only when it is one of the picks that run
 * recorded, compared by commit: a pick someone amended is a custom commit, whatever trailer it kept
 * (ON-48).
 *
 * @remarks
 * Stainlex-own, UNCONFIRMED against Stainless. Exit `1`: a repository state the user resolves.
 * Checking the resolution now would report those commits as changes the integration made, and the
 * reset that follows a Fatal would take them off the branch, so the build stops before it checks,
 * resets or moves anything (P5). The remedy never rewinds the integrated branch.
 */
export class CustomCommitAfterResolutionException extends DomainException {
  readonly code = 'customCommitAfterResolution';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the SDK repository.
   * @param integratedBranch - the integrated branch, by name.
   * @param customCommits - the commits after the resolution that are not picks the build
   *   recorded, oldest first.
   */
  constructor(
    readonly repositoryPath: string,
    readonly integratedBranch: string,
    readonly customCommits: readonly string[],
  ) {
    super(
      `Integration cannot continue in ${repositoryPath}: '${integratedBranch}' holds commits made ` +
        `after the conflict review's resolution that stainlex did not pick (${customCommits.join(', ')}), ` +
        "and the resolution's custom code has not been checked yet. Checking it now would count " +
        'them as changes the integration made, so nothing was checked, reset or moved, and they ' +
        `stay on '${integratedBranch}'. If the resolution is right as it stands, delete ` +
        `'${integratedConflictBranch}' and '${generatedConflictBranch}' (in this clone and on ` +
        `'${productionRemote}'), run 'git fetch --prune ${productionRemote}', and build again.`,
      [repositoryPath],
    );
  }
}
