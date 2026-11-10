import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the config `init` proposed does not load: the emitter wrote something the config
 * loader or the schema refuses.
 *
 * @remarks
 * Exit `1`, like `TopLevelEditionMissingException`: this is a fault in stainlex, not in the user's
 * input, and nothing has been written when it is raised.
 */
export class InitConfigInvalidException extends DomainException {
  readonly code = 'initConfigInvalid';

  readonly exitCode = 1;

  /**
   * @param findings - the messages of the Errors and Fatals the check raised.
   */
  constructor(readonly findings: readonly string[]) {
    super(
      `The config init proposed does not load, so nothing was written. This is a bug in stainlex: ${findings.join(' ')}`,
    );
  }
}
