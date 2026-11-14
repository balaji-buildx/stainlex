import type { GitRepositoryService } from '@stainlex/repo';
import type { ISurfaceReader, SurfaceDiffService } from '@stainlex/surface';

import type { IParityCheck } from '../ports/parity-check.port.js';
import type { AdoptionReleasePathService } from '../services/adoption-release-path.service.js';

/**
 * The services `AdoptionDriftService` classifies the drift with.
 */
export interface IAdoptionDriftParts {
  /** Writes G0's tree and lists the changed paths, in the scratch clone only. */
  gitRepositoryService: GitRepositoryService;
  /** Writes G0's manifest version into both sides, so release state is never drift. */
  adoptionReleasePathService: AdoptionReleasePathService;
  /** The surface reader of every target that can be adopted. */
  readers: readonly ISurfaceReader[];
  /** Diffs G0's public surface against T1's. */
  surfaceDiffService: SurfaceDiffService;
  /** Runs parity checks 1–3 for the internal class. */
  parityCheck: IParityCheck;
}
