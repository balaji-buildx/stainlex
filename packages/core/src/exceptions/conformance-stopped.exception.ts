import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when stainlex is stopped (`stop()`, on SIGINT or SIGTERM) while a conformance fixture is
 * being prepared, so its driver's compile is refused rather than run (F20) (unconfirmed name).
 *
 * @remarks
 * Exit `1`, as a stopped run's failed steps are; the CLI exits `130` or `143` for the interrupt
 * anyway. It is kept apart from `ConformanceFixtureBuildException` because the fixture did not fail
 * to build: the run was stopped.
 */
export class ConformanceStoppedException extends DomainException {
  readonly code = 'conformanceStopped';

  readonly exitCode = 1;

  /**
   * @param fixture - the fixture being prepared when the run was stopped.
   */
  constructor(readonly fixture: string) {
    super(`The conformance run was stopped while the fixture '${fixture}' was being prepared.`);
  }
}
