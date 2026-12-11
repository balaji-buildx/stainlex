import type { IMonitorAssertionResult } from './i-monitor-assertion-result.js';

/**
 * The one JSON document the Runscope shim writes on stdout (F48, design §10, task 957), narrowed by
 * `validateScriptShimResult` before `DenoScriptSandbox` reads it.
 */
export interface IScriptShimResult {
  /** Every variable after the script, by name. */
  variables: Record<string, string>;
  /** One result per assertion the script made, in order; `expected` and `actual` are at most 200 characters. */
  assertions: IMonitorAssertionResult[];
  /** What the script logged through `log` or `console.*`, in order, not yet redacted. */
  logLines: string[];
  /** The first line of what the script threw, other than a Chai assertion error; `null` when it ran to the end. */
  error: string | null;
}
