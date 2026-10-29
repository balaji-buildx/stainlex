import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a target's `output_path` is, or contains, something a build must never replace: the
 * workspace file's directory, the config file, a spec, the current directory, the home directory
 * or a filesystem root.
 *
 * @remarks
 * Exit `2`, invalid usage: the workspace file points the output at the wrong place. A build
 * replaces everything at its output path in one swap, so an output path that holds the project's
 * own inputs would delete them. It is raised by discovery, before anything is read or written.
 */
export class OutputPathOverlapException extends DomainException {
  readonly code = 'outputPathOverlap';

  readonly exitCode = 2;

  /**
   * @param target - the target whose output path overlaps, for example `typescript`.
   * @param outputPath - the output path, absolute and POSIX.
   * @param protectedPath - what it would replace, described for the user, for example
   *   `the config file /work/acme/stainless.yml`.
   */
  constructor(
    readonly target: string,
    readonly outputPath: string,
    protectedPath: string,
  ) {
    super(
      `targets.${target}.output_path resolves to ${outputPath}, which is or contains ${protectedPath}. A build replaces everything at its output path, so point targets.${target}.output_path in the workspace file at an empty or new directory of its own.`,
    );
  }
}
