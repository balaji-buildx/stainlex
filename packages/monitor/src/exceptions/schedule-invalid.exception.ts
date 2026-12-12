import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a loaded schedule cannot be evaluated: a cron expression that never fires, or a schedule with
 * neither `every` nor `cron`.
 *
 * @remarks
 * Exit `1`. The loader already refuses such files as `Monitor/ScheduleInvalid` diagnostics, so this is raised
 * only for a schedule that did not come through the loader.
 */
export class ScheduleInvalidException extends DomainException {
  readonly code = 'Monitor/ScheduleInvalid';

  readonly exitCode = 1;

  /** @param reason - what is wrong with the schedule, as a sentence. */
  constructor(readonly reason: string) {
    super(reason);
  }
}
