import type { IScriptRunOutcome } from '../interfaces/i-script-run-outcome.js';
import { MonitorCommandNotBuiltException } from '../exceptions/monitor-command-not-built.exception.js';
import type { IScriptSandbox } from '../ports/script-sandbox.port.js';

/**
 * The `IScriptSandbox` binding until task 957 binds `DenoScriptSandbox`: every method raises {@link MonitorCommandNotBuiltException}.
 *
 * @remarks
 * Core's `monitor.wiring.ts` binds it, and its task deletes it when it binds the real adapter (pre-flight C3).
 */
export class NotBuiltScriptSandbox implements IScriptSandbox {
  /**
   * Refuses to run a script.
   *
   * @returns a promise rejected with {@link MonitorCommandNotBuiltException}.
   */
  runScript(): Promise<IScriptRunOutcome> {
    return Promise.reject(new MonitorCommandNotBuiltException('script sandbox'));
  }
}
