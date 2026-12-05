import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a forge reports that the file listing of a revision was cut short, so a partial
 * list is never used as the whole.
 *
 * @remarks
 * Exit `1` because it is a failed step the user can act on (a repository larger than the forge's
 * listing limit), not a stainlex fault.
 */
export class RepositoryTreeTruncatedException extends DomainException {
  readonly code = 'repositoryTreeTruncated';

  readonly exitCode = 1;

  /**
   * @param revision - the revision whose listing was cut.
   */
  constructor(readonly revision: string) {
    super(
      `The forge cut the file listing of ${revision} short, so the files cannot be listed whole.`,
      [],
    );
  }
}
