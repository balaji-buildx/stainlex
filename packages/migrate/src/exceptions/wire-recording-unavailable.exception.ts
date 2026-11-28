import { DomainException } from '@stainlex/diagnostics';

/**
 * A wire recording command could not run to completion: it did not start, or it ran past its time
 * limit. The recording proves nothing either way, so it stops rather than compare a partial one.
 *
 * @remarks
 * Exit `1`, because the user can act on it (install the toolchain, raise the limit). A suite whose
 * tests fail still ran, so it is recorded: failing tests are check 1's finding, not this one.
 */
export class WireRecordingUnavailableException extends DomainException {
  readonly code = 'wireRecordingUnavailable';

  readonly exitCode = 1;

  /**
   * @param command - the executable that was run.
   * @param reason - why it did not complete.
   */
  constructor(command: string, reason: string) {
    super(`The wire recording could not run ${command}: ${reason}.`);
  }
}
