import type { IParityCaseBase } from './i-parity-case-base.js';

/**
 * A case a later milestone needs but whose check cannot be written yet, because its inputs or its
 * harness do not exist. It is registered so the tally shows the roadmap.
 *
 * @remarks
 * It always fails, so it can never be promoted by accident: the milestone that is due to pass it
 * replaces it with a real case.
 */
export interface IPlannedCase extends IParityCaseBase {
  /** What has to be built before the case can run. */
  plannedWork: string;
}
