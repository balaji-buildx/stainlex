import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a target's output path already holds something this build would not write: a `.git`
 * entry, or any file or directory outside the build's own output files.
 *
 * @remarks
 * Exit `2`, invalid usage: the workspace file points the output at a directory stainlex does not
 * own. Writing replaces the whole output path, so going ahead would delete that content (P5:
 * custom code is never overwritten). Adopting an existing SDK repository, with its history and
 * custom code kept, is F37, which M0 does not have. It is raised before anything is written, so
 * the output path is untouched.
 */
export class OutputPathNotOwnedException extends DomainException {
  readonly code = 'outputPathNotOwned';

  readonly exitCode = 2;

  /**
   * @param outputPath - the output path, as the caller gave it.
   * @param content - what is there that the build would not write, worded for the user, for example
   *   `'.git'` or `'src/custom.ts', which this build does not write`.
   */
  constructor(
    readonly outputPath: string,
    content: string,
  ) {
    super(
      `Refusing to write the SDK to ${outputPath}: it holds ${content}, and a build replaces everything there. Adopting an existing SDK repository with its history and custom code (F37) is not in M0; point the target's output_path in the workspace file at an empty or new directory instead.`,
      [outputPath],
    );
  }
}
