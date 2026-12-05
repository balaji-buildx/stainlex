import type { IAdoptionStepsParts } from './i-adoption-steps-parts.js';
import type { AdoptionStepsService } from '../services/adoption-steps.service.js';

/**
 * The collaborators of `AdoptionResumeService`, `stainlex adopt --resume` and `--rollback`.
 */
export interface IAdoptionResumeParts extends Pick<
  IAdoptionStepsParts,
  | 'migrateModule'
  | 'diagnosticsModule'
  | 'gitRepositoryService'
  | 'gitBranchService'
  | 'createForgeHost'
> {
  /** Concludes the run: `--push`, the release state and the report. */
  adoptionStepsService: AdoptionStepsService;
}
