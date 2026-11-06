import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when an SDK's files cannot be committed to the output path.
 *
 * @remarks
 * Exit `1` because it is a failed step, not a stainlex fault: a path that escapes the output root, or
 * a disk that refuses a write, is something the user can act on. When it is raised, the output path
 * holds exactly what it held before the run.
 */
export class OutputWriteFailedException extends DomainException {
  readonly code = 'outputWriteFailed';

  readonly exitCode = 1;

  /**
   * @param outputPath - the output path that was being written.
   * @param reason - why the write failed, already worded for the user.
   * @param reasonPaths - the absolute paths `reason` names, such as a temporary directory.
   */
  constructor(
    readonly outputPath: string,
    reason: string,
    reasonPaths: readonly string[] = [],
  ) {
    super(`Could not write the SDK to ${outputPath}: ${reason}`, [outputPath, ...reasonPaths]);
  }
}
