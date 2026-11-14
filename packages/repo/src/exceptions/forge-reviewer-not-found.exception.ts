import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a review is requested from a user name the forge does not know.
 *
 * @remarks
 * Exit `2` because it is invalid usage: the reviewer list is configuration, and the user fixes it by
 * naming someone the forge has.
 */
export class ForgeReviewerNotFoundException extends DomainException {
  readonly code = 'forgeReviewerNotFound';

  readonly exitCode = 2;

  /**
   * @param forge - the forge that was asked, such as `GitLab`.
   * @param username - the user name no account answers to.
   */
  constructor(
    readonly forge: string,
    readonly username: string,
  ) {
    super(`${forge} has no user named '${username}' to request a review from.`, []);
  }
}
