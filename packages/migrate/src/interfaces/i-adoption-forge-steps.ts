import type { AdoptionIntegrationService } from '../services/adoption-integration.service.js';
import type { AdoptionPushService } from '../services/adoption-push.service.js';
import type { AdoptionRollbackService } from '../services/adoption-rollback.service.js';

/**
 * The `adopt` steps that reach the forge, built for one forge: the conflict review step 5 opens,
 * `--push` (step 9) and the rollback after it (M7 appendix §C).
 */
export interface IAdoptionForgeSteps {
  /** Step 5: G1, N1, and the one adoption conflict review on the forge. */
  adoptionIntegrationService: AdoptionIntegrationService;
  /** Step 9, `--push`: G1 and N1 pushed, and the adoption PR on the forge. */
  adoptionPushService: AdoptionPushService;
  /** The rollback paths of appendix §C; after `--push`, the PR closed or a revert PR opened. */
  adoptionRollbackService: AdoptionRollbackService;
}
