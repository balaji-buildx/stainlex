import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `stainlex adopt --push` is asked to publish an adoption whose run still holds an
 * unsuppressed Error or Fatal.
 *
 * @remarks
 * Exit `1`, a diagnostic failure (F42). M7 design §3.3 step 9 and appendix §C refuse the push "while
 * any unsuppressed Error remains". The refusal comes before any git command or forge call, so
 * nothing is pushed and no PR is opened; the scratch clone keeps G1 and N1 for the report.
 */
export class AdoptionPushRefusedException extends DomainException {
  readonly code = 'adoptionPushRefused';

  readonly exitCode = 1;

  /**
   * @param diagnosticCodes - the codes of the unsuppressed Errors and Fatals, in the order raised.
   */
  constructor(readonly diagnosticCodes: readonly string[]) {
    super(
      `Cannot push the adoption: the run still holds an unsuppressed Error (${diagnosticCodes.join(', ')}). Nothing was pushed and no PR was opened. Fix each finding, or suppress it with a reasoned diagnostics.ignored entry, and run adopt --push again.`,
    );
  }
}
