import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a README example in the config cannot be rendered as a call that compiles against
 * the generated SDK.
 *
 * @remarks
 * Exit `1`: the example comes from the user's config, so they can fix it. Throwing rather than
 * writing the call anyway keeps a broken snippet out of the README (F34, P1).
 */
export class InvalidReadmeExampleException extends DomainException {
  readonly code = 'invalidReadmeExample';

  readonly exitCode = 1;

  /**
   * @param keyPath - the config key of the example, for example `readme.example_requests.default`.
   * @param reason - what is wrong with it.
   */
  constructor(
    readonly keyPath: string,
    reason: string,
  ) {
    super(`Cannot render the README example at ${keyPath}: ${reason}`);
  }
}
