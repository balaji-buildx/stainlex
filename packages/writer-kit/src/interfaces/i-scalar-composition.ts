import type { TypeReference } from '@stainlex/sdk-model';

/**
 * What a composition with a scalar part, or of lists only, is, as a target decides it
 * (`ITestValueTypeReader.resolveScalarComposition`): a value that satisfies every part, or the
 * reason none can be proved.
 */
export interface IScalarComposition {
  /**
   * The primitive or constant that alone satisfies every part, or `null` when the parts cannot be
   * proved satisfiable by one value.
   */
  valueType: TypeReference | null;
  /** Why no value is proved, written for a finding; `null` when `valueType` is set. */
  refusal: string | null;
  /**
   * `true` when the refusal is a value with no valid derivation (T11, D4; F35, task 124), which the
   * test leaves out or skips with `Test/ValueOmitted`, rather than a shape that blocks the target.
   * Absent for every other refusal and for a proved value. A stainlex rule, UNCONFIRMED.
   */
  hasNoDerivation?: true;
}
