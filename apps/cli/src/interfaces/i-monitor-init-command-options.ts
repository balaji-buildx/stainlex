import type { MonitorCiProvider } from '@stainlex/monitor';

/**
 * The flags of `stainlex monitor init`, as commander parses them (F48, design §3.4).
 */
export interface IMonitorInitCommandOptions {
  /** `--ci github|gitlab`: the CI system to write the scheduled workflow for. */
  ci: MonitorCiProvider;
  /** `--dir`: the directory of the check files, whose `{{env.NAME}}` uses become the workflow's secrets. */
  dir: string;
  /** `--output <file>`: where to write the workflow; absent for the provider's default path. */
  output?: string;
}
