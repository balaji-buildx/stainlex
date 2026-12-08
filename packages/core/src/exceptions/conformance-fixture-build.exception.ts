import { DomainException } from '@stainlex/diagnostics';
import type { IChildProcessOutcome } from '@stainlex/writer-kit';

/** What follows a quoted compile output that was cut. */
const cutOutputMarker = '\n…';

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

  /**
   * The failure of a fixture whose driver did not compile: how the compile ended, with the start of
   * what it printed (marked `…` when cut), or why it did not start.
   *
   * @param fixture - the fixture's name, its folder under `fixtures/`.
   * @param outcome - how the driver's compile ended.
   * @returns the exception to throw.
   */
  static fromCompileOutcome(
    fixture: string,
    outcome: IChildProcessOutcome,
  ): ConformanceFixtureBuildException {
    if (outcome.spawnError !== null) {
      return new ConformanceFixtureBuildException(
        fixture,
        `the driver compile did not start: ${outcome.spawnError}`,
      );
    }
    let ending: string;
    if (outcome.timedOut) {
      ending = 'timed out';
    } else if (outcome.exitCode === null) {
      ending = `was killed by ${outcome.signal ?? 'a signal'}`;
    } else {
      ending = `exited with code ${outcome.exitCode}`;
    }
    const marker = outcome.isOutputCut ? cutOutputMarker : '';
    return new ConformanceFixtureBuildException(
      fixture,
      `the driver compile ${ending}: ${outcome.outputHead.trim()}${marker}`,
    );
  }
}
