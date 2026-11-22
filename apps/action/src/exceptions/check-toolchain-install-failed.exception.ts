import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the action cannot install the check toolchain it needs (M6 task 596): npm could not
 * start, ran past its time limit, or exited non-zero, as it does with no registry access.
 *
 * @remarks
 * Exit `1`, as a toolchain missing from stainlex's own installation is (`CheckCommandUnavailable`):
 * the user can act on it, by giving the runner registry access or naming an installed toolchain in
 * `STAINLEX_TOOLCHAIN_NODE_MODULES`.
 */
export class CheckToolchainInstallFailedException extends DomainException {
  readonly code = 'checkToolchainInstallFailed';

  readonly exitCode = 1;

  /**
   * @param directory - where the install was to go.
   * @param reason - how npm ended, with the end of its output.
   */
  constructor(
    readonly directory: string,
    reason: string,
  ) {
    super(
      `Cannot install the check toolchain into ${directory}: ${reason}. Give the runner access to the npm registry, or name an installed toolchain in STAINLEX_TOOLCHAIN_NODE_MODULES.`,
    );
  }
}
