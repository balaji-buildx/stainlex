import type { IImportItem } from './i-import-item.js';
import type { IImportReportContext } from './i-import-report-context.js';
import type { IPlannedFile } from './i-planned-file.js';
import type { IRunscopeTestFidelity } from './i-runscope-test-fidelity.js';

/**
 * The plan of one `monitor import runscope`: the files it writes, and what the report was built from (F48 tasks 960
 * and 961).
 */
export interface IRunscopeImportRun {
  /** The check files and `environments.yml` the import would write, with the report last; paths are relative to `--out`. */
  plannedFiles: IPlannedFile[];
  /** Every import item, in the order the importer raised them. */
  items: IImportItem[];
  /** The per-test fidelity counts. */
  fidelity: IRunscopeTestFidelity[];
  /** What the report names beside the items. */
  context: IImportReportContext;
}
