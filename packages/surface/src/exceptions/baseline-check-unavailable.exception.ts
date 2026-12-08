import { DomainException } from '@stainlex/diagnostics';

/**
 * A baseline check command could not run to completion: it did not start, or it ran past its time
 * limit. The check proves nothing either way, so it stops rather than report the tests as passing.
 *
 * @remarks
 * Exit `1`, because the user can act on it (install the toolchain, raise the limit).
 */
export class BaselineCheckUnavailableException extends DomainException {
  readonly code = 'baselineCheckUnavailable';

  readonly exitCode = 1;

  /**
   * @param command - the executable that was run.
   * @param reason - why it did not complete.
   */
  constructor(command: string, reason: string) {
    super(`The baseline check could not run ${command}: ${reason}.`);
  }
}
