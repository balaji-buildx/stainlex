import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import type { IScriptRunOutcome } from '../interfaces/i-script-run-outcome.js';
import type { IScriptRunRequest } from '../interfaces/i-script-run-request.js';
import type { IScriptSandbox } from '../ports/script-sandbox.port.js';

/**
 * The script sandbox of a runner that has none (Workers, Lambda): a script that reaches it fails its step.
 */
export class RefusingScriptSandbox implements IScriptSandbox {
  /**
   * Refuses a script.
   *
   * @param request - the script that cannot run here.
   * @returns an outcome of kind `script` whose reason is "scripts are not supported on this runner", with the
   *   variables unchanged.
   */
  runScript(request: IScriptRunRequest): Promise<IScriptRunOutcome> {
    return Promise.resolve({
      variables: request.context.variables,
      assertions: [],
      logLines: [],
      failure: {
        kind: MonitorFailureKind.script,
        reason: 'scripts are not supported on this runner',
      },
    });
  }
}
