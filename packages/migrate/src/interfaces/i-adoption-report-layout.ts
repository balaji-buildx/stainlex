import type { AdoptionLayoutVariant } from '../enums/adoption-layout-variant.enum.js';

/**
 * The layout section of the adoption report (repo adoption §1).
 */
export interface IAdoptionReportLayout {
  /** The variant the repository was detected as. */
  variant: AdoptionLayoutVariant;
  /** The integrated branch's name. */
  integratedBranch: string;
  /** The stlc cross-check line, or `null` for any other variant. */
  stlcCrossCheckLine: string | null;
}
