import type { GitBranchService, GitRepositoryService } from '@stainlex/repo';
import type { ISurfaceReader } from '@stainlex/surface';
import type { IProcessRunner, IToolchain } from '@stainlex/writer-kit';

import type { IParityCheck } from '../ports/parity-check.port.js';
import type { AdoptionReleasePathService } from '../services/adoption-release-path.service.js';
import type { AdoptionWorkspaceService } from '../services/adoption-workspace.service.js';

/**
 * What the migrate module hands the wiring of `adopt`'s steps 4 to 9.
 */
export interface IAdoptionWiringParts {
  /** Every git read and write in the scratch clone. */
  gitRepositoryService: GitRepositoryService;
  /** Compare-and-swapped branch moves, tips and push targets. */
  gitBranchService: GitBranchService;
  /** Writes the manifest version into both sides of the drift. */
  adoptionReleasePathService: AdoptionReleasePathService;
  /** The scratch clone, which the rollback before `--push` deletes. */
  adoptionWorkspaceService: AdoptionWorkspaceService;
  /** The surface readers the drift's surface step reads G0 and T1 with. */
  readers: readonly ISurfaceReader[];
  /** Parity checks 1 to 3, which accept an internal drift (task 631). */
  parityCheck: IParityCheck;
  /** Runs the AST merge's grammar programs. */
  processRunner: IProcessRunner;
  /** Finds the AST merge's installed toolchain. */
  toolchain: IToolchain;
}
