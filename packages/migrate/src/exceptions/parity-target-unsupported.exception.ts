import { DomainException } from '@stainlex/diagnostics';

/**
 * A fixture's parity run names a target no surface reader understands, so no check can run.
 *
 * @remarks
 * Exit `2`: the fixture is misdescribed. `adopt`'s parity check never raises it; there an unreadable
 * target fails toward public drift instead.
 */
export class ParityTargetUnsupportedException extends DomainException {
  readonly code = 'parityTargetUnsupported';

  readonly exitCode = 2;

  /**
   * @param target - the target the fixture names.
   */
  constructor(target: string) {
    super(`No parity checks can run for the ${target} target: no surface reader understands it.`);
  }
}
