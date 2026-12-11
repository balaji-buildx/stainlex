import type { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';

/**
 * How one assertion of a step ended (F48, appendix C.2, appendix A.4).
 */
export interface IMonitorAssertionResult {
  /** What was asserted, such as `json $.id equals 42` or `matchesSchema`. */
  description: string;
  /** How it ended. */
  status: MonitorStepStatus;
  /** `<operator> <value>`, templated. */
  expected: string;
  /** The actual value as JSON text, at most 200 characters, redacted. */
  actual: string;
}
