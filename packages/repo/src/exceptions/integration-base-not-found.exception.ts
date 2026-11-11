import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the integrated branch's first-parent chain holds no `Stainlex-Generated-Commit`
 * trailer, so stainlex cannot tell which generated commits it already carries.
 *
 * @remarks
 * A stainlex choice (UNCONFIRMED against Stainless): replaying the whole `generated` history would be
 * a guess, and for an adopted repository it would re-apply every earlier build. Exit `1` because it
 * is a repository state the user can act on, not invalid usage.
 */
export class IntegrationBaseNotFoundException extends DomainException {
  readonly code = 'integrationBaseNotFound';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the SDK repository.
   * @param integratedBranch - the branch whose first-parent chain was searched.
   */
  constructor(
    readonly repositoryPath: string,
    readonly integratedBranch: string,
  ) {
    super(
      `No commit on the first-parent chain of '${integratedBranch}' in ${repositoryPath} names a ` +
        'generated commit, so the generated commits it still needs cannot be told apart.',
      [repositoryPath],
    );
  }
}
