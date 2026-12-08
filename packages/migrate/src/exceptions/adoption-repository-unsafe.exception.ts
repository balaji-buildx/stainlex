import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `stainlex adopt` is given a repository it must not start from: its working tree has
 * uncommitted changes, or its integrated branch lacks commits the exported mirror has.
 *
 * @remarks
 * Exit `2`, invalid usage (F42): the repository is not in the state adoption requires (repo
 * adoption §2, precondition 4), and the user fixes it and runs again. It is raised before anything
 * is rebuilt, and adoption itself writes nothing to the repository.
 */
export class AdoptionRepositoryUnsafeException extends DomainException {
  readonly code = 'adoptionRepositoryUnsafe';

  readonly exitCode = 2;

  /**
   * @param repositoryPath - the repository, as `adopt` was given it.
   * @param branch - the branch the problem is on: the checked-out branch for a dirty tree, the
   *   integrated branch for a tip that lost commits; `null` for a detached `HEAD`.
   * @param reason - what is wrong, worded for the user and ending without a full stop.
   */
  constructor(
    readonly repositoryPath: string,
    readonly branch: string | null,
    reason: string,
  ) {
    super(
      `Cannot adopt ${repositoryPath}: ${reason} (branch ${branch ?? 'none, HEAD is detached'}). Commit or discard the changes, or re-export the repository, and run adopt again.`,
      [repositoryPath],
    );
  }
}
