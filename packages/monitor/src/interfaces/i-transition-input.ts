import type { IMonitorCheckResult } from './i-monitor-check-result.js';
import type { IMonitorState } from './i-monitor-state.js';
import type { IScheduleInterval } from './i-schedule-interval.js';

/**
 * Everything `CheckTransitionService.computeTransitions` reads: the one parameter, under the cap of four
 * (F48, appendix 2 §J.3, pre-flight C12).
 */
export interface ITransitionInput {
  /** The state file as the previous run left it. */
  previous: IMonitorState;
  /** How each check that ran this time ended. */
  results: readonly IMonitorCheckResult[];
  /** The run's time, from `IClock`; the only time the computation reads. */
  now: Date;
  /** What the CI workflow passes as `--runner-interval`; `null` for the daemon and when none is passed. */
  runnerIntervalMs: number | null;
  /** The schedule interval of each check that has a schedule. */
  intervals: readonly IScheduleInterval[];
}
