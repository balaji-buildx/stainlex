import type { IDiffJsonReport } from '../../../packages/core/src/index.js';

/** One `stainlex diff --breaking` run of the F38 suite: how it ended and its parsed result (task 578). */
export interface IF38DiffRun {
  /** The CLI's exit code. */
  readonly exitCode: number | null;
  /** The `--format json` result. */
  readonly report: IDiffJsonReport;
}
