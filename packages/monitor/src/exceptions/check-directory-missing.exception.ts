import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the check directory (`--dir`, default `monitors`) is missing or is not a directory (F48, design §5
 * step 1).
 *
 * @remarks
 * Exit `2`, invalid usage, as for any missing input the user names: nothing runs, nothing is sent and nothing is
 * written. `monitor run`, `daemon`, `init` and `bundle` raise it, the daemon before its first pass. The message
 * names the directory as it was given, never the file system's raw error.
 */
export class CheckDirectoryMissingException extends DomainException {
  readonly code = 'checkDirectoryMissing';

  readonly exitCode = 2;

  /** @param directory - the check directory, as it was given. */
  constructor(readonly directory: string) {
    super(`No checks directory at ${directory}. Create it, or name another with --dir.`);
  }
}
