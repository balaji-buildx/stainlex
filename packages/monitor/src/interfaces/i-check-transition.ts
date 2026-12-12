/**
 * What changed for one check between two runs: a recovery, missed runs, or both (F48, design §8.2, appendix 2
 * §J.3). One per check that changed state or missed runs; it feeds Slack (appendix B.3 and B.4) and the report.
 */
export interface ICheckTransition {
  /** The check's name. */
  checkName: string;
  /** Whether it passed now after failing in the previous run (appendix B.3). */
  isRecovered: boolean;
  /** Runs failed in a row before this one (the `k` of B.3); `0` when not recovered. */
  failedRuns: number;
  /** When that run of failures began (B.3's time); `null` when not recovered. */
  failingSince: Date | null;
  /** Runs missed since the previous one (the `c` of B.4); `0` when none. */
  missedRuns: number;
  /** When the check last ran (B.4's time); `null` when it has no state entry. */
  lastRunAt: Date | null;
  /** The run's time minus `lastRunAt`, in milliseconds; `null` when it has no state entry. */
  gapMs: number | null;
  /** The larger of the check's and the runner's interval (the `d` of B.4); `null` when the check has no schedule. */
  intervalMs: number | null;
}
