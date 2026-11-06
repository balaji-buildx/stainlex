import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the operating system refuses to let `workspace init` write the workspace file: no
 * permission, `.stainless` already a file, or a file system without hard links.
 *
 * @remarks
 * Exit `2`, invalid usage: the current directory cannot take the file, which is about where
 * stainlex was run, not a stainlex fault. It is not writer-kit's `outputWriteFailed` (exit `1`),
 * which is about replacing a target's output path in a build step. Nothing is left behind: the
 * temporary file is removed, and so is `.stainless/` when this run created it.
 */
export class WorkspaceFileWriteFailedException extends DomainException {
  readonly code = 'workspaceFileWriteFailed';

  readonly exitCode = 2;

  /**
   * @param path - the file or directory that could not be created, absolute and POSIX.
   * @param reason - the operating system's error code, for example `EACCES`.
   */
  constructor(
    readonly path: string,
    reason: string,
  ) {
    super(`workspace init cannot create ${path} (${reason}). Nothing was written.`, [path]);
  }
}
