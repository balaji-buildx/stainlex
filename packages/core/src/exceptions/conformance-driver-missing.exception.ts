import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when conformance is run for a target that has no conformance driver (F20).
 *
 * @remarks
 * Exit `2`, invalid usage: the target named cannot be run, and nothing was built.
 */
export class ConformanceDriverMissingException extends DomainException {
  readonly code = 'conformanceDriverMissing';

  readonly exitCode = 2;

  /**
   * @param target - the target named.
   * @param knownTargets - the targets that have a driver.
   */
  constructor(
    readonly target: string,
    knownTargets: readonly string[],
  ) {
    super(
      `The ${target} target has no conformance driver. Targets with one: ${knownTargets.join(', ')}.`,
    );
  }
}
