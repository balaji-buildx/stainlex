import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the build mode lacks an environment variable it cannot open its conflict review
 * without, such as GitLab's `CI_PROJECT_PATH`.
 *
 * @remarks
 * Exit `2`, invalid usage: nothing was built, and the same job works once the variable is set.
 */
export class BuildSettingMissingException extends DomainException {
  readonly code = 'buildSettingMissing';

  readonly exitCode = 2;

  /**
   * @param setting - the variable that is missing.
   */
  constructor(readonly setting: string) {
    super(`The build mode needs ${setting}, and it is not set.`, [setting]);
  }
}
