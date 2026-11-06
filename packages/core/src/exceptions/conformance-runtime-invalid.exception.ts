import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the executable given to `stainlex conformance --runtime` cannot run the drivers
 * (M2b task 84) (unconfirmed name).
 *
 * @remarks
 * Exit `2`, invalid usage: the file is missing, or it did not answer `--version` with a version, so
 * nothing was built.
 */
export class ConformanceRuntimeInvalidException extends DomainException {
  readonly code = 'conformanceRuntimeInvalid';

  readonly exitCode = 2;

  /**
   * @param executable - the path given to `--runtime`.
   * @param reason - why it cannot run the drivers.
   */
  constructor(
    readonly executable: string,
    reason: string,
  ) {
    super(`The conformance runtime '${executable}' cannot run the drivers: ${reason}.`);
  }
}
