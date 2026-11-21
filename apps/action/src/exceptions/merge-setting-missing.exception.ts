import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the merge mode lacks what it cannot run without: the event file, the pull request in
 * it, its number or merge commit, or `GITHUB_REPOSITORY`.
 *
 * @remarks
 * Exit `2`, invalid usage: nothing was built, and the mode works once it runs on a `pull_request`
 * event in a GitHub workflow. Nothing is guessed.
 */
export class MergeSettingMissingException extends DomainException {
  readonly code = 'mergeSettingMissing';

  readonly exitCode = 2;

  /**
   * @param setting - the variable or event field that is missing.
   */
  constructor(readonly setting: string) {
    super(`The merge mode needs ${setting}, and it is not set: run it on a pull_request event.`, [
      setting,
    ]);
  }
}
