import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the edition registry has no top-level edition, so `init` has no edition to write.
 *
 * @remarks
 * Exit `1`, an internal failure: the registry always lists the top-level editions, so this means the
 * registry handed to the edition service is broken, not that the user's input is wrong.
 */
export class TopLevelEditionMissingException extends DomainException {
  readonly code = 'topLevelEditionMissing';

  readonly exitCode = 1;

  constructor() {
    super('The edition registry lists no top-level edition, so init cannot write one.');
  }
}
