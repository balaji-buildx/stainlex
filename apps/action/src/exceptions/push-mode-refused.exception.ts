import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when push mode cannot tell which mode owns a push: a previewed merge came in with any other
 * merged pull request or below the pushed tip, the event's `commits[]` may be truncated, or
 * `GITHUB_REPOSITORY` is not set, so the pull requests cannot be looked up.
 *
 * @remarks
 * Exit `1`: the run ran and failed. Neither `merge` nor `build` runs, because picking one could
 * integrate the wrong pull request's edited commit messages, or none of them (P1).
 */
export class PushModeRefusedException extends DomainException {
  readonly code = 'pushModeRefused';

  readonly exitCode = 1;

  /**
   * @param reason - why no mode ran.
   */
  constructor(readonly reason: string) {
    super(`The push was not built: ${reason}.`);
  }
}
