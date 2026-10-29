import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when more than one root spec is given (repeated `--spec`), which M0 cannot combine yet.
 *
 * @remarks
 * Combining several root specs is F1's, and lands in phase 1 milestone M1. Until then stainlex
 * refuses rather than building from the first spec and silently dropping the others (P1). Exit `2`,
 * invalid usage: the same run with one `--spec` works.
 */
export class MultipleSpecsNotYetSupportedException extends DomainException {
  readonly code = 'multipleSpecsNotYetSupported';

  readonly exitCode = 2;

  /**
   * @param specPaths - the specs that were given.
   */
  constructor(readonly specPaths: readonly string[]) {
    super(
      `${specPaths.length} specs were given (${specPaths.join(', ')}); combining several specs lands in phase 1 (F1, M1). Pass one --spec.`,
    );
  }
}
