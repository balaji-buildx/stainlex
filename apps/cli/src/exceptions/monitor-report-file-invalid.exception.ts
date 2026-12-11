import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the file `stainlex monitor explain` is given is not a run report (F48, design §3.4).
 *
 * @remarks
 * Exit `2`, invalid usage: the input is missing, is not JSON, or does not match the run report's schema.
 */
export class MonitorReportFileInvalidException extends DomainException {
  readonly code = 'monitorReportFileInvalid';

  readonly exitCode = 2;

  /**
   * @param path - the file that was given.
   * @param reason - why it is not a run report.
   */
  constructor(
    readonly path: string,
    readonly reason: string,
  ) {
    super(
      `${path} is not a stainlex monitor run report (${reason}); run monitor run --format json to make one.`,
    );
  }
}
