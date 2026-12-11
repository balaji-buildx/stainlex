import type { IMonitorAssertionResult } from './i-monitor-assertion-result.js';
import type { IMonitorStepFailure } from './i-monitor-step-failure.js';

/**
 * What a script run came to (F48, appendix D.1).
 */
export interface IScriptRunOutcome {
  /** Every variable after the script, by name. */
  variables: Record<string, string>;
  /** One result per assertion the script made. */
  assertions: IMonitorAssertionResult[];
  /** What the script logged, in order, redacted. */
  logLines: string[];
  /** Why the script failed, with kind `script`; `null` when it ran to the end. */
  failure: IMonitorStepFailure | null;
}
