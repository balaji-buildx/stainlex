import { DomainException, type IDiagnostic } from '@stainlex/diagnostics';

/**
 * Raised when one side of `stainlex diff` does not build into an SDK, so there is nothing to compare.
 *
 * @remarks
 * Exit `1`, a failed run: the revision's own spec or config, or one of its targets' checks, is at
 * fault. A diff never reports an empty comparison as "no changes".
 */
export class DiffBuildFailedException extends DomainException {
  readonly code = 'diffBuildFailed';

  readonly exitCode = 1;

  /**
   * @param side - `base` or `head`.
   * @param revision - the revision built, or `null` for the working tree.
   * @param failures - the Error and Fatal diagnostics the build reported, in order, their paths
   *   relative to the side's workspace root; may be empty. The message lists their texts.
   */
  constructor(
    readonly side: string,
    readonly revision: string | null,
    readonly failures: readonly IDiagnostic[],
  ) {
    const reasons = failures.map(({ message }) => message);
    super(
      `The ${side} build (${revision ?? 'the working tree'}) did not produce an SDK to compare${reasons.length === 0 ? '.' : `: ${reasons.join('; ')}`}`,
    );
  }
}
