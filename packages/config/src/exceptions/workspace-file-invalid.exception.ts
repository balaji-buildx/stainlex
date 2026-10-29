import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a workspace file does not have the shape S14 documents, for example a number where a
 * path belongs.
 *
 * @remarks
 * Exit `1`: it is a problem with the user's input. An exception rather than a diagnostic, because
 * discovery runs before a collector exists and no catalogued code covers the workspace file yet.
 */
export class WorkspaceFileInvalidException extends DomainException {
  readonly code = 'workspaceFileInvalid';

  readonly exitCode = 1;

  /**
   * @param workspaceFile - the file that failed, as a POSIX path.
   * @param reasons - the schema's description of every violation.
   */
  constructor(
    readonly workspaceFile: string,
    reasons: string,
  ) {
    super(`The workspace file ${workspaceFile} is not valid: ${reasons}.`);
  }
}
