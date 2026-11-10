import { DomainException } from '@stainlex/diagnostics';

/**
 * Two surfaces cannot be classified: they are of different targets, or no compatibility rules are
 * registered for their target. Classification stops rather than judge a change by another target's
 * rules.
 *
 * @remarks
 * Exit `1`, because it is a failed step the caller can act on (compare two SDKs of one target), not a
 * stainlex fault.
 */
export class SurfaceClassificationException extends DomainException {
  readonly code = 'surfaceClassificationFailed';

  readonly exitCode = 1;

  /**
   * @param message - what could not be classified, naming the target.
   * @param reportedPaths - the absolute paths the message names, exactly as written in it.
   */
  constructor(message: string, reportedPaths: readonly string[] = []) {
    super(message, reportedPaths);
  }
}
