import type { IScriptRequestView } from './i-script-request-view.js';
import type { IScriptResponseView } from './i-script-response-view.js';

/**
 * What a script sees through the Runscope shim (F48, appendix D.1).
 */
export interface IScriptContext {
  /** The step's request. */
  request: IScriptRequestView;
  /** The step's response; `null` in a before script. */
  response: IScriptResponseView | null;
  /** The variables in scope, by name. */
  variables: Record<string, string>;
}
