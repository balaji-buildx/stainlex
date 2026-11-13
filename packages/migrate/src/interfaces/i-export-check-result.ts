import type { IManualExportItem } from './i-manual-export-item.js';

/**
 * What `migrate --check-export` returns besides its diagnostics.
 */
export interface IExportCheckResult {
  /** The items no file can show, in list order; the report prints them as manual. */
  manualItems: readonly IManualExportItem[];
}
