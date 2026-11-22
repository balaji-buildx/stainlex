import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `stainlex preview` is given no `--base` and the revision it would compare with, the
 * release branch the config names or `origin/HEAD`, is missing or shares no history with `HEAD`.
 *
 * @remarks
 * Exit `2`: the missing `--base` is the user's input to supply, not a failed step. A preview never
 * picks another base on its own.
 */
export class PreviewBaseNotFoundException extends DomainException {
  readonly code = 'previewBaseNotFound';

  readonly exitCode = 2;

  /**
   * @param repositoryPath - the repository that was searched.
   * @param revision - the revision `HEAD` was compared with.
   * @param source - where that revision came from: a config key path, or `origin/HEAD`.
   */
  constructor(
    readonly repositoryPath: string,
    readonly revision: string,
    readonly source: string,
  ) {
    super(
      `There is no merge base of HEAD and '${revision}' (from ${source}) in ${repositoryPath}: the revision is missing or shares no history with HEAD. Name the base with --base <rev>.`,
      [repositoryPath],
    );
  }
}
