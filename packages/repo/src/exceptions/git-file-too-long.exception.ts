import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a file read whole at a revision is longer than stainlex keeps of one file
 * (`gitFileLimitChars`), so it is never returned cut.
 *
 * @remarks
 * Exit `1`: a failed step the user can act on (a binary or generated file where a text file was
 * expected), not a stainlex fault.
 */
export class GitFileTooLongException extends DomainException {
  readonly code = 'gitFileTooLong';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the repository it was read from.
   * @param revisionPath - the revision and the file's path, `<revision>:<path>`.
   * @param limitChars - the most characters kept of one file.
   */
  constructor(
    readonly repositoryPath: string,
    readonly revisionPath: string,
    limitChars: number,
  ) {
    super(
      `Cannot read ${revisionPath} in ${repositoryPath}: it is longer than the ${String(limitChars)} characters stainlex reads of one file.`,
      [repositoryPath],
    );
  }
}
