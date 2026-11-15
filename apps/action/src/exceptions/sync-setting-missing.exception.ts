import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the sync mode lacks an input or an environment variable it cannot run without, such
 * as `spec_url`.
 *
 * @remarks
 * Exit `2`, invalid usage: nothing ran, and the same workflow works once the setting is given.
 */
export class SyncSettingMissingException extends DomainException {
  readonly code = 'syncSettingMissing';

  readonly exitCode = 2;

  /**
   * @param setting - the input or variable that is missing.
   */
  constructor(readonly setting: string) {
    super(`The sync mode needs ${setting}, and it is not set.`, [setting]);
  }
}
