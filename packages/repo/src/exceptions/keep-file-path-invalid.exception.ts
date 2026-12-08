import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a `keep_files` path is not a plain repo-relative path: absolute, climbing out with
 * `..`, or inside `.git`. Stainlex deletes and copies at these paths, so it refuses to follow one.
 */
export class KeepFilePathInvalidException extends DomainException {
  readonly code = 'keepFilePathInvalid';

  readonly exitCode = 2;

  /**
   * @param keepFilePath - the path as the config wrote it.
   */
  constructor(readonly keepFilePath: string) {
    super(
      `keep_files path '${keepFilePath}' must be relative to the repository root, without '..' and outside .git.`,
      [keepFilePath],
    );
  }
}
