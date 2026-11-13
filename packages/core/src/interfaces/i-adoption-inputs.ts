import type { ISuppressionRule } from '@stainlex/diagnostics';
import type { IAdoptionInputCandidate } from '@stainlex/migrate';

/**
 * What `adopt` measured of its candidate spec and config, for the input-pinning ladder.
 */
export interface IAdoptionInputs {
  /** The candidate's hashes, endpoint count and transformed-spec comparison; `null` when there is none. */
  candidate: IAdoptionInputCandidate | null;
  /**
   * The candidate config's reasoned `diagnostics.ignored` rules for `Adoption/InputsUnpinned`, the
   * only suppression adopt applies; a rule without a `reason` is left out.
   */
  suppressionRules: readonly ISuppressionRule[];
}
