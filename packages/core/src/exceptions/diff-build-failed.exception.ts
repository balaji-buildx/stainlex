import { DomainException } from '@stainlex/diagnostics';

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
   * @param reasons - the errors the build reported, in order; may be empty.
   */
  constructor(
    readonly side: string,
    readonly revision: string | null,
    reasons: readonly string[],
  ) {
    super(
      `The ${side} build (${revision ?? 'the working tree'}) did not produce an SDK to compare${reasons.length === 0 ? '.' : `: ${reasons.join('; ')}`}`,
    );
  }
}
