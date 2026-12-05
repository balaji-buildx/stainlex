import type { IAdoptJsonReport } from '../../../apps/cli/src/interfaces/i-adopt-json-report.js';

/**
 * One in-process run of `stainlex adopt --format json` in task 641's adoption repository.
 */
export interface IAdoptionCliRun {
  /** Its exit code. */
  exitCode: number;
  /** The JSON report it printed, checked against `adoptResultSchema`. */
  report: IAdoptJsonReport;
  /** What it printed on stderr. */
  stderr: string;
}
