import type { ScriptPhase } from '../enums/script-phase.enum.js';
import type { IScriptContext } from './i-script-context.js';

/**
 * One script for the sandbox to run (F48, appendix D.1, design §10).
 */
export interface IScriptRunRequest {
  /** The script's source, as written in the check file. */
  source: string;
  /** Whether it runs before the request or after the response. */
  phase: ScriptPhase;
  /** The only hosts the script may reach. */
  allowedHosts: string[];
  /** The request, the response and the variables the script sees. */
  context: IScriptContext;
  /** How long the script itself may run, in milliseconds; Deno's start-up does not count against it. */
  timeoutMs: number;
  /** How long is left of the check's deadline, in milliseconds: the most the whole process may take. */
  deadlineMs: number;
}
