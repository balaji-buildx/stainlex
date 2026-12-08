import type { AdoptionDatePairingService } from '../services/adoption-date-pairing.service.js';

/**
 * The services `AdoptionInputPinningService` delegates to.
 */
export interface IAdoptionInputPinningParts {
  /** Runs rung 4, the config-repo date pairing, the one rung that reads git. */
  adoptionDatePairingService: AdoptionDatePairingService;
}
