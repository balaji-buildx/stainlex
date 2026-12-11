import type { IMonitorWriteOutcome } from './i-monitor-write-outcome.js';
import type { IRunscopeTestFidelity } from './i-runscope-test-fidelity.js';

/**
 * What `monitor import runscope` did (F48, appendix D.2, appendix C.4).
 */
export interface IRunscopeImportOutcome extends IMonitorWriteOutcome {
  /** The text of `runscope-import-report.md`. */
  reportText: string;
  /** How faithfully each test converted. */
  fidelity: IRunscopeTestFidelity[];
}
