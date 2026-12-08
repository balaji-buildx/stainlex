import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a revision the user named (a tag, a branch or a commit) is not in the repository.
 *
 * @remarks
 * Exit `2` because the revision is the user's input: naming one that does not exist is invalid
 * usage, not a failed step.
 */
export class RevisionNotFoundException extends DomainException {
  readonly code = 'revisionNotFound';

  readonly exitCode = 2;

  /**
   * @param repositoryPath - the repository that was searched.
   * @param revision - the revision as the user named it.
   */
  constructor(
    readonly repositoryPath: string,
    readonly revision: string,
  ) {
    super(`No commit '${revision}' in the git repository ${repositoryPath}.`, [repositoryPath]);
  }
}
