import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `workspace init` or `init` is given more than one `--spec`.
 *
 * @remarks
 * Exit `2`, invalid usage: a workspace file's `openapi_spec` names one spec (S14), so several
 * cannot be written without inventing a shape Stainless does not read. `lint` and `build` still
 * combine several `--spec` flags (F1).
 */
export class TooManyWorkspaceSpecsException extends DomainException {
  readonly code = 'tooManyWorkspaceSpecs';

  readonly exitCode = 2;

  /**
   * @param specCount - how many specs were given.
   * @param command - the command that was given them, as the user types it.
   */
  constructor(
    readonly specCount: number,
    command = 'workspace init',
  ) {
    super(
      `${command} was given ${specCount} specs, but a workspace file's openapi_spec names one. Pass a single --spec.`,
    );
  }
}
