import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a fast-forward push is rejected on every attempt (`Repo/PushRejected`, F37).
 *
 * @remarks
 * Exit `1` because it is a failed step the user can act on: the remote's branch moved, or refuses
 * the update, and stainlex never forces it.
 */
export class PushRejectedException extends DomainException {
  readonly code = 'pushRejected';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the repository that pushed.
   * @param remote - the remote that rejected the push.
   * @param branches - the branches that were pushed.
   * @param attempts - how many times the push was tried.
   */
  constructor(
    readonly repositoryPath: string,
    readonly remote: string,
    readonly branches: readonly string[],
    readonly attempts: number,
  ) {
    super(
      `The remote '${remote}' rejected the push of ${branches.join(', ')} from ${repositoryPath} ` +
        `${String(attempts)} times; nothing was forced.`,
      [repositoryPath],
    );
  }
}
