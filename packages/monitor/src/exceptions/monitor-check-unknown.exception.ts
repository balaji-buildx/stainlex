import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `monitor run` names a check that no loaded check file declares (F48, design §5 step 1).
 *
 * @remarks
 * Exit `2`, a usage error: nothing runs, nothing is sent and no state is written. The message names each unknown
 * name and every check that did load, so the user can correct the command line.
 */
export class MonitorCheckUnknownException extends DomainException {
  readonly code = 'unknownCheck';

  readonly exitCode = 2;

  /**
   * @param unknownNames - the names given on the command line that match no loaded check, in the order given.
   * @param knownNames - the names of the checks that loaded, sorted; empty when none did.
   */
  constructor(
    readonly unknownNames: readonly string[],
    readonly knownNames: readonly string[],
  ) {
    const known = knownNames.length === 0 ? 'no check loaded' : `known: ${knownNames.join(', ')}`;
    super(`No check named ${unknownNames.join(', ')} (${known}).`);
  }
}
