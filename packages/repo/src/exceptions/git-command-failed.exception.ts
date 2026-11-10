import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a git command cannot start, runs past its time limit, or exits with an error.
 *
 * @remarks
 * Exit `1` because it is a failed step the user can act on (a directory that is not a git
 * repository, a git that is not installed, a locked index), not a stainlex fault.
 */
export class GitCommandFailedException extends DomainException {
  readonly code = 'gitCommandFailed';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the repository the command ran in.
   * @param gitArguments - the git subcommand and its arguments, as run.
   * @param reason - why it failed, already worded for the user.
   */
  constructor(
    readonly repositoryPath: string,
    gitArguments: readonly string[],
    reason: string,
  ) {
    super(`git ${gitArguments.join(' ')} failed in ${repositoryPath}: ${reason}`, [repositoryPath]);
  }
}
