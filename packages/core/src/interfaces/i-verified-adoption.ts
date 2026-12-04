import type { IAdoptionInvariant, IAdoptionRecord } from '@stainlex/migrate';

/**
 * An adoption whose N1 step 6 checked: the record step 5 left, or the one `--resume` made from a
 * merged conflict review, with the reviewed tip as N1, and step 6's verdict.
 */
export interface IVerifiedAdoption {
  /** The record: the target, the integrated branch, the forge repository and the commits. */
  record: IAdoptionRecord;
  /** Step 6; `null` when a conflict review holds D, so there is no N1 yet. */
  invariant: IAdoptionInvariant | null;
}
