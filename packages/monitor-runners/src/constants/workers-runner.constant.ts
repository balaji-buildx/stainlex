import { runnerEnvironmentVariables } from './runner-environment.constant.js';

/**
 * Where the Workers runner keeps its state (F48, M16 appendix §C.1): the one row of the `_stainlex_monitor_state` table of the D1
 * binding.
 *
 * @remarks
 * The D1 store ignores its path; this one only names the state in a diagnostic. A binding does not know its
 * database's name, so the path names the binding.
 */
export const workersStatePath = `d1://${runnerEnvironmentVariables.stateDatabase}/_stainlex_monitor_state`;
