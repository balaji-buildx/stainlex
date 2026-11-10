import { DomainException } from '@stainlex/diagnostics';

/**
 * Two surfaces cannot be classified: they are of different targets, or no compatibility rules are
 * registered for their target. Classification stops rather than judge a change by another target's
 * rules.
 *
 * @remarks
 * Exit `2`, invalid usage, as for a target with no conformance driver (`ConformanceDriverMissing`):
 * what the caller named cannot be classified, and nothing was compared. `DomainException` allows only
 * `1` (a failed step) and `2` (invalid usage); a stainlex bug is any other error and exits `3`, which
 * a missing registration is not, since a target gains its rules with its task.
 */
export class SurfaceClassificationException extends DomainException {
  readonly code = 'surfaceClassificationFailed';

  readonly exitCode = 2;

  /**
   * @param message - what could not be classified, naming the target.
   * @param reportedPaths - the absolute paths the message names, exactly as written in it.
   */
  constructor(message: string, reportedPaths: readonly string[] = []) {
    super(message, reportedPaths);
  }
}
