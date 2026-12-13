import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a conformance driver's installed package cannot be linked into a built fixture root,
 * because a real directory, not a link, already sits where the link goes (F20; release 0.1, task 1104)
 * (unconfirmed name).
 *
 * @remarks
 * Exit `1`, a failed step, as a fixture that does not build is. stainlex only ever writes links there,
 * so the directory came from elsewhere; it is never deleted, because it may hold someone's files. The
 * message names the path, so it can be removed by hand.
 */
export class ConformancePackageLinkBlockedException extends DomainException {
  readonly code = 'conformancePackageLinkBlocked';

  readonly exitCode = 1;

  /**
   * @param packageName - the package that could not be linked, such as `ws`.
   * @param linkPath - where its link goes: `<fixture root>/node_modules/<package>`.
   */
  constructor(
    readonly packageName: string,
    readonly linkPath: string,
  ) {
    super(
      `Cannot link ${packageName} from stainlex's installation: ${linkPath} is a directory, not a link stainlex made. Remove it and run again.`,
    );
  }
}
