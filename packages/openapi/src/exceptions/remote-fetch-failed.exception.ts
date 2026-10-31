import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a remote `$ref` document cannot be fetched or is not YAML or JSON.
 *
 * @remarks
 * Internal to bundling: the bundler catches it and records `Schema/ExternalReference` at every
 * `$ref` that names the URL, so it never reaches the CLI. It is still a `DomainException` because
 * it is a deliberate failure about the user's input, not a stainlex fault; the exit code is the
 * one that finding would cause.
 */
export class RemoteFetchFailedException extends DomainException {
  readonly code = 'remoteFetchFailed';

  readonly exitCode = 1;

  /**
   * @param url - the URL that was asked for.
   * @param reason - why it failed, in the user's terms, ending without a full stop.
   */
  constructor(
    readonly url: string,
    readonly reason: string,
  ) {
    super(`The remote document ${url} cannot be used: ${reason}.`);
  }
}
