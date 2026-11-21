import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when release mode cannot run with what it was given: no `config_path`, no target whose
 * `production_repo` names the repository (or more than one), a release asset that is missing or
 * outside the repository, or a merged release PR with no merge commit.
 *
 * @remarks
 * Exit `2`, invalid usage: nothing was pushed, tagged or released, and the same workflow works once
 * the setting is fixed.
 */
export class ReleaseModeRefusedException extends DomainException {
  readonly code = 'releaseModeRefused';

  readonly exitCode = 2;

  /**
   * @param reason - what is wrong, worded for the user and ending without a full stop.
   */
  constructor(readonly reason: string) {
    super(`Release mode cannot run: ${reason}.`);
  }
}
