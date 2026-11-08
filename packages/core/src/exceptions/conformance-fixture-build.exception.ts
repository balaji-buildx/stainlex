import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a conformance fixture's SDK cannot be built, or its driver cannot be compiled, so none
 * of its scenarios can run (F20).
 *
 * @remarks
 * Exit `1`, a failed step: the fixture is stainlex's own, so a fixture that does not build is a
 * regression the run reports, as a failed build step is, not a usage error.
 */
export class ConformanceFixtureBuildException extends DomainException {
  readonly code = 'conformanceFixtureBuild';

  readonly exitCode = 1;

  /**
   * @param fixture - the fixture's name, its folder under `fixtures/`.
   * @param reason - why it did not build: its first Error or Fatal, or the compile's output excerpt.
   */
  constructor(
    readonly fixture: string,
    reason: string,
  ) {
    super(`The conformance fixture '${fixture}' did not build: ${reason}`);
  }
}
