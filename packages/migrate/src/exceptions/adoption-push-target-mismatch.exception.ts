import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `stainlex adopt --push` would push to a repository other than the one the forge
 * opens the adoption PR on: `git remote get-url --push origin` names another `owner/repo`, such as
 * a fork set as the `pushurl`.
 *
 * @remarks
 * Exit `2`, invalid usage (F42). The PR's head would be a branch the PR cannot see, so nothing is
 * pushed and no PR is opened (task 626 note, item 1). The comparison ignores case and a trailing
 * `.git`; a push target that is a local path names no forge repository and is not compared
 * (stainlex's own choice, UNCONFIRMED).
 */
export class AdoptionPushTargetMismatchException extends DomainException {
  readonly code = 'adoptionPushTargetMismatch';

  readonly exitCode = 2;

  /**
   * @param pushTarget - where `git push origin` would push.
   * @param pushRepository - the `owner/repo` the push target names.
   * @param forgeRepository - the `owner/repo` the forge opens the PR on.
   */
  constructor(
    readonly pushTarget: string,
    readonly pushRepository: string,
    readonly forgeRepository: string,
  ) {
    super(
      `Cannot push the adoption: origin pushes to ${pushTarget} (${pushRepository}), but the adoption PR is opened on ${forgeRepository}, the target's production_repo, so the PR could not see the pushed branch. Nothing was pushed. Point origin's push URL at ${forgeRepository}, or correct production_repo, and run adopt --push again.`,
    );
  }
}
