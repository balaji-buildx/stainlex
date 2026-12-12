import type { MonitorRunnerTarget } from '@stainlex/monitor';

/**
 * The flags of `stainlex monitor init`, as commander parses them (F48, design §3.4).
 */
export interface IMonitorInitCommandOptions {
  /** `--target`: what to write the deploy files for, a CI system or a serverless runner. */
  target?: MonitorRunnerTarget;
  /** `--ci`: an alias of `--target`, kept since M13. */
  ci?: MonitorRunnerTarget;
  /** `--dir`: the directory of the check files, whose `{{env.NAME}}` uses become the deploy files' secret names. */
  dir: string;
  /** `--output <file>`: where to write: the workflow file for a CI target, the directory for a serverless one; absent for the default paths. */
  output?: string;
}
