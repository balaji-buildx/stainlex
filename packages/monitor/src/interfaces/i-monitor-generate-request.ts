import type { IMonitorBuildSource } from './i-monitor-build-source.js';

/**
 * What `monitor generate` asks for (F48, appendix D.2, design §12).
 */
export interface IMonitorGenerateRequest {
  /** Where the SDK model the checks are generated from comes from. */
  buildSource: IMonitorBuildSource;
  /** The `--out` directory (default `monitors/generated`). */
  outputDirectory: string;
  /** Whether `--dry-run` is on: plan the files, write none. */
  isDryRun: boolean;
}
