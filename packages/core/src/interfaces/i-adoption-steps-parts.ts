import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type { IMigrateModule, IParityWriterCheck } from '@stainlex/migrate';
import type { GitBranchService, GitRepositoryService, IReviewRequestHost } from '@stainlex/repo';
import type { ISdkModel } from '@stainlex/sdk-model';

/**
 * The collaborators of `AdoptionStepsService`, `stainlex adopt` steps 4 to 9.
 */
export interface IAdoptionStepsParts {
  /** The adoption steps, and the factory of those that reach a forge. */
  migrateModule: IMigrateModule;
  /** The suppression service and the fail-on policy. */
  diagnosticsModule: IDiagnosticsModule;
  /** Reads the adopted tree's workflow names and fingerprints D, in the scratch clone. */
  gitRepositoryService: GitRepositoryService;
  /** Reads push targets and moves branches compare-and-swapped, for `--resume`. */
  gitBranchService: GitBranchService;
  /** The generator's version, which G1's body and trailer record. */
  generatorVersion: string;
  /**
   * Builds the forge the adoption PR is opened on.
   *
   * @param forgeRepository - the target's `production_repo` as `owner/repo`, or `null`.
   * @returns the forge.
   */
  createForgeHost: (forgeRepository: string | null) => IReviewRequestHost;
  /**
   * Builds the writer check parity check 1 compiles G0's tests against T1 with (task 633).
   *
   * @param target - T1's target.
   * @param model - the SDK model T1 was written from.
   * @returns the check, or `null` when the target has no writer.
   */
  createWriterCheck: (target: string, model: ISdkModel) => IParityWriterCheck | null;
}
