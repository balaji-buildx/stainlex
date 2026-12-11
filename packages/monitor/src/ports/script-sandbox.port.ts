import type { IScriptRunOutcome } from '../interfaces/i-script-run-outcome.js';
import type { IScriptRunRequest } from '../interfaces/i-script-run-request.js';

/**
 * Runs one before or after script of a step in the sandbox, with the Runscope shim (F48, design §3.2 and §10,
 * appendix D.1).
 *
 * @remarks
 * Production binds `DenoScriptSandbox` over writer-kit's `IProcessRunner`, bound to core's one
 * `ChildProcessService`, so `stop` and `kill` reach the sandbox (task 957).
 */
export interface IScriptSandbox {
  /**
   * Runs one script.
   *
   * @param request - the source, its phase, the hosts it may reach, its context and its time limit.
   * @returns the variables after the script, its assertions and log lines, or the failure that stopped it.
   */
  runScript(request: IScriptRunRequest): Promise<IScriptRunOutcome>;
}
