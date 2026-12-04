import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type { IMigrateModule } from '@stainlex/migrate';

import type { AdoptionInputService } from '../services/adoption-input.service.js';
import type { AdoptionStepsService } from '../services/adoption-steps.service.js';
import type { BuildService } from '../services/build.service.js';

/**
 * The collaborators of `AdoptionService`, `stainlex adopt` steps 0 to 3, each narrowed to what it
 * calls.
 */
export interface IAdoptionParts {
  /** Measures the candidate spec and config for the input-pinning ladder. */
  adoptionInputService: Pick<AdoptionInputService, 'measureCandidate' | 'measureConfigCommit'>;
  /** Builds T1 and the SDK model it was written from. */
  buildService: Pick<BuildService, 'buildWithModel'>;
  /** The adoption steps. */
  migrateModule: IMigrateModule;
  /** The collector factory. */
  diagnosticsModule: IDiagnosticsModule;
  /** Steps 4 to 9, the report and the suppressions. */
  adoptionStepsService: Pick<AdoptionStepsService, 'runSteps' | 'concludeRefused' | 'suppress'>;
}
