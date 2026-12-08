import type { SpawnSyncReturns } from 'node:child_process';

/** One run of a generated publish script against the registry stubs, for its specs. */
export interface IPublishScriptRun {
  /** The finished process: its status, stdout and stderr. */
  run: SpawnSyncReturns<string>;
  /** Each call a stub recorded, in order, as `<command> <arguments>`. */
  calls: readonly string[];
}
