import type { IMonitorCheckResult } from '../interfaces/i-monitor-check-result.js';
import type { IMonitorCheckState } from '../interfaces/i-monitor-check-state.js';
import type { IMonitorState } from '../interfaces/i-monitor-state.js';
import type { ICheckTransition } from '../interfaces/i-check-transition.js';
import type { IScheduleInterval } from '../interfaces/i-schedule-interval.js';
import type { ITransitionInput } from '../interfaces/i-transition-input.js';
import { MonitorCheckStatus } from '../enums/monitor-check-status.enum.js';

/** A check misses runs when the gap exceeds this many intervals (design §8.2). */
const missedRunGapFactor = 2;

/**
 * Compares a run with the state the previous one left, and builds the next state (F48, design §7 and §8.2).
 *
 * @remarks
 * Pure: the run's time arrives as `now`. A skipped check counts as failing, as it fails the run (design §5).
 */
export class CheckTransitionService {
  /**
   * Finds each check that recovered or missed runs.
   *
   * @param input - the previous state, this run's results, its time, the runner's interval and each check's interval.
   * @returns one transition per such check, sorted by name; a check with no state entry has none. A result's
   *   `overlapSkipped` fires are not counted again as missed runs.
   */
  computeTransitions(input: ITransitionInput): ICheckTransition[] {
    const previousByName = this.indexByName(input.previous.checks);
    return input.results
      .flatMap((result) => {
        const previous = previousByName.get(result.name);
        return previous === undefined ? [] : [this.transitionOf(result, previous, input)];
      })
      .filter((transition) => transition.isRecovered || transition.missedRuns > 0)
      .sort((left, right) => this.compareNames(left.checkName, right.checkName));
  }

  /**
   * Folds this run into the state: each result replaces its check's entry, every other entry stays.
   *
   * @param previous - the state the previous run left.
   * @param results - how each check that ran this time ended.
   * @param now - the run's time, written as each result's `lastRunAt`.
   * @param intervals - the schedule interval of each check that has one; an entry absent here keeps the interval
   *   the previous state held.
   * @returns the next state, checks sorted by name.
   */
  toNextState(
    previous: IMonitorState,
    results: readonly IMonitorCheckResult[],
    now: Date,
    intervals: readonly IScheduleInterval[] = [],
  ): IMonitorState {
    const entries = this.indexByName(previous.checks);
    for (const result of results) {
      const interval = intervals.find((candidate) => candidate.checkName === result.name);
      entries.set(
        result.name,
        this.nextEntry(result, entries.get(result.name), now, interval?.intervalMs),
      );
    }
    const checks = [...entries.values()].sort((left, right) =>
      this.compareNames(left.name, right.name),
    );
    return { schemaVersion: 1, checks };
  }

  private transitionOf(
    result: IMonitorCheckResult,
    previous: IMonitorCheckState,
    input: ITransitionInput,
  ): ICheckTransition {
    const lastRunAt = new Date(previous.lastRunAt);
    const gapMs = input.now.getTime() - lastRunAt.getTime();
    const interval = input.intervals.find((candidate) => candidate.checkName === result.name);
    const intervalMs =
      interval === undefined ? null : Math.max(interval.intervalMs, input.runnerIntervalMs ?? 0);
    const isRecovered =
      result.status === MonitorCheckStatus.passed && previous.consecutiveFailures > 0;
    return {
      checkName: result.name,
      isRecovered,
      failedRuns: isRecovered ? previous.consecutiveFailures : 0,
      failingSince:
        isRecovered && previous.failingSince !== null ? new Date(previous.failingSince) : null,
      missedRuns:
        intervalMs === null
          ? 0
          : Math.max(0, this.countMissedRuns(gapMs, intervalMs) - result.overlapSkipped),
      lastRunAt,
      gapMs,
      intervalMs,
    };
  }

  private countMissedRuns(gapMs: number, intervalMs: number): number {
    return gapMs > missedRunGapFactor * intervalMs ? Math.floor(gapMs / intervalMs) - 1 : 0;
  }

  private nextEntry(
    result: IMonitorCheckResult,
    previous: IMonitorCheckState | undefined,
    now: Date,
    intervalMs: number | undefined,
  ): IMonitorCheckState {
    const instant = now.toISOString();
    const isPassing = result.status === MonitorCheckStatus.passed;
    return {
      name: result.name,
      lastRunAt: instant,
      lastStatus: result.status,
      ...this.nextFailureRun(isPassing, previous, instant),
      scheduleIntervalMs: intervalMs ?? previous?.scheduleIntervalMs ?? null,
    };
  }

  private nextFailureRun(
    isPassing: boolean,
    previous: IMonitorCheckState | undefined,
    instant: string,
  ): Pick<IMonitorCheckState, 'consecutiveFailures' | 'failingSince'> {
    if (isPassing) {
      return { consecutiveFailures: 0, failingSince: null };
    }
    return {
      consecutiveFailures: (previous?.consecutiveFailures ?? 0) + 1,
      failingSince: previous?.failingSince ?? instant,
    };
  }

  private indexByName(checks: readonly IMonitorCheckState[]): Map<string, IMonitorCheckState> {
    return new Map(checks.map((check) => [check.name, check]));
  }

  private compareNames(left: string, right: string): number {
    if (left === right) {
      return 0;
    }
    return left < right ? -1 : 1;
  }
}
