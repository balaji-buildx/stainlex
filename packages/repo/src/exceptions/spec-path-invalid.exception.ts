import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the spec's path is not a plain repo-relative file path: empty, absolute, climbing out
 * with `..`, or inside `.git`. Spec sync commits a file at that path, so it refuses to follow one.
 */
export class SpecPathInvalidException extends DomainException {
  readonly code = 'specPathInvalid';

  readonly exitCode = 2;

  /**
   * @param specPath - the path as the caller gave it.
   */
  constructor(readonly specPath: string) {
    super(
      `The spec path '${specPath}' must be relative to the repository root, without '..' and outside .git.`,
      [specPath],
    );
  }
}
