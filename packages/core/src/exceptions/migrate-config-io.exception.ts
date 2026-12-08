import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `migrate --write` cannot read or write the config file (no permission, a read-only
 * file system, the file removed meanwhile).
 *
 * @remarks
 * Exit `1`, as `LintFixConfigIoException`: the cause is the user's environment, which they can fix.
 * The config is left as it was: the write goes to a temporary file that is removed on failure.
 */
export class MigrateConfigIoException extends DomainException {
  readonly code = 'migrateConfigIo';

  readonly exitCode = 1;

  /**
   * @param file - the config file, relative to the workspace root.
   * @param action - `read` or `write`.
   * @param reason - the operating system's message.
   */
  constructor(
    readonly file: string,
    action: 'read' | 'write',
    reason: string,
  ) {
    super(`migrate --write could not ${action} ${file}: ${reason}`);
  }
}
