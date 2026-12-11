import type { IScriptRunOutcome } from '../interfaces/i-script-run-outcome.js';
import type { IScriptRunRequest } from '../interfaces/i-script-run-request.js';
import type { IScriptSandbox } from '../ports/script-sandbox.port.js';

/**
 * A script sandbox for specs whose checks have no script: any script that reaches it rejects, so a spec that runs
 * one by mistake fails loudly instead of starting Deno.
 */
export class RefusingScriptSandbox implements IScriptSandbox {
  /**
   * Rejects every script.
   *
   * @param request - the script that should not have run.
   * @returns never; always rejects.
   */
  runScript(request: IScriptRunRequest): Promise<IScriptRunOutcome> {
    return Promise.reject(new Error(`no script runs in this spec (${request.phase} script)`));
  }
}
