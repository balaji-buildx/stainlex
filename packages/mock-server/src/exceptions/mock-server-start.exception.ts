import { DomainException } from '@stainlex/diagnostics';
import { mockServerHost } from '@stainlex/sdk-model';

/**
 * Raised when the mock server cannot be started: the port is taken, the spec is unreadable or Prism
 * does not answer in time.
 *
 * @remarks
 * Exit `1`: every cause is something the user can act on (free the port, fix the spec path), so it
 * is a failed step rather than an internal fault. The message carries the tail of Prism's output so
 * the cause is visible without a second run.
 */
export class MockServerStartException extends DomainException {
  readonly code = 'mockServerStart';

  readonly exitCode = 1;

  /**
   * @param port - the port the mock server was asked to listen on.
   * @param reason - why it did not start, already resolved, for example Prism's own error text.
   * @param reasonPaths - the absolute paths `reason` may name, such as the spec file, so the CLI
   *   reports them relative to the workspace root (M59/M63).
   */
  constructor(
    readonly port: number,
    reason: string,
    reasonPaths: readonly string[] = [],
  ) {
    super(`The mock server could not start on ${mockServerHost}:${port}: ${reason}`, reasonPaths);
  }
}
