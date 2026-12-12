import type { IBundleCopy } from './i-bundle-copy.js';
import type { IMonitorBundleSummary } from './i-monitor-bundle-summary.js';
import type { IPlannedFile } from './i-planned-file.js';

/**
 * Everything `monitor bundle` will write, decided before anything is (F48, M16 design §6).
 */
export interface IMonitorBundlePlan {
  /** The text files, `monitor-data.mjs` and `bundle-summary.json`, relative to the output directory. */
  files: IPlannedFile[];
  /** The runtime, and the layer's Deno, cache and shim when a Lambda check has a script. */
  copies: IBundleCopy[];
  /** What the bundle holds, as `bundle-summary.json` says. */
  summary: IMonitorBundleSummary;
}
