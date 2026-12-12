import type { IMonitorAssertionResult } from './i-monitor-assertion-result.js';
import type { IMonitorStepFailure } from './i-monitor-step-failure.js';

/**
 * What one before or after script of a step came to, ready to join the step's result (F48, design §10, task 959).
 *
 * @remarks
 * Every text is already redacted with the run's redaction set: the sandbox hands them back unredacted (task 957).
 */
export interface IStepScriptOutcome {
  /** The variables the script set or changed, by name; the attempt adds them to its scope. Never reported. */
  setVariables: Record<string, string>;
  /** One result per assertion the script made, redacted. */
  assertions: IMonitorAssertionResult[];
  /** What the script logged, in order, redacted. */
  logLines: string[];
  /** Why the script failed, redacted; `null` when it ran to the end. */
  failure: IMonitorStepFailure | null;
}
