import type { IMonitorBuildSource } from '@stainlex/monitor';

import type { ICliOptions } from './i-cli-options.js';

/**
 * What every `monitor` subcommand takes from the group: the two inputs they all fill the same way (F48, design §3.4).
 */
export interface IMonitorCommandInputs {
  /**
   * Fills the build source from the global `--config` and `--spec` flags and the run's start directory.
   *
   * @param globals - the global flags.
   * @returns the source; the start directory is its one copy (pre-flight C23).
   */
  toBuildSource(globals: ICliOptions): IMonitorBuildSource;

  /**
   * Reads stainlex's own environment, which `{{env.NAME}}` and `--token-env` read.
   *
   * @returns the variables that are set.
   */
  resolveEnvironment(): Readonly<Record<string, string>>;
}
