import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IMonitorCheckResult } from './i-monitor-check-result.js';
import type { IMonitorNotificationResult } from './i-monitor-notification-result.js';

/**
 * What `RunReportService.buildReport` turns into a run report (F48, appendix C.2).
 */
export interface IRunReportInput {
  /** The run's label. */
  label: string;
  /** When the run started, from `IClock`. */
  startedAt: Date;
  /** When the run finished, from `IClock`. */
  finishedAt: Date;
  /** One result per check, in any order. */
  results: readonly IMonitorCheckResult[];
  /** One result per Slack route. */
  notifications: readonly IMonitorNotificationResult[];
  /** Every diagnostic the run raised. */
  diagnostics: readonly IDiagnostic[];
}
