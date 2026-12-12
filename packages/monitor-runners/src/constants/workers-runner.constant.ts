import { runnerEnvironmentVariables } from './runner-environment.constant.js';

/**
 * Where the Workers runner keeps its state and reports (F48, M16 appendix §C.1 and §C.3), named by the bindings of
 * `wrangler.toml`.
 *
 * @remarks
 * A binding does not know its bucket's or database's name, so the paths name the binding. The D1 store ignores its
 * path (one row); the state path only names it in a diagnostic. The report path is the one the Slack card shows.
 */
export const workersRunnerPaths = {
  /** The state's one row, in the `monitorState` table of the D1 binding. */
  statePath: `d1://${runnerEnvironmentVariables.stateDatabase}/monitorState`,
  /** The reports' prefix in the R2 binding: a run's report is `<reportDirectory>/<UTC start time>.html`. */
  reportDirectory: `r2://${runnerEnvironmentVariables.reportBucket}/reports`,
} as const;
