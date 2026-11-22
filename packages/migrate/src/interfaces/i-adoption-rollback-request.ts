import type { IAdoptionIntegration } from './i-adoption-integration.js';

/**
 * What a rollback after `--push` undoes: the commits step 5 made, as they now are on the remote.
 */
export interface IAdoptionRollbackRequest {
  /** A clone of the SDK repository with the remote configured; `generated` may be local or not. */
  repositoryPath: string;
  /** The remote `--push` pushed to, by name. */
  remote: string;
  /** The integrated branch (`next` or `main`), by name. */
  integratedBranch: string;
  /** G0, G1 and N1, as step 5 made them. */
  integration: IAdoptionIntegration;
}
