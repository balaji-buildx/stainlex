import type { MonitorBundleTarget } from '@stainlex/monitor';

/**
 * The flags of `stainlex monitor bundle`, as commander parses them (F48, M16 design §6).
 */
export interface IMonitorBundleCommandOptions {
  /** `--target`: the serverless runner to bundle for. */
  target: MonitorBundleTarget;
  /** `--dir`: the directory of the check files. */
  dir: string;
  /** `--out <dir>`: the absent or empty directory to write the bundle to; absent for `dist/monitor-<target>`. */
  out?: string;
}
