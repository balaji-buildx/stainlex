import { existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  daemonReportDirectoryName,
  daemonReportsKept,
  daemonRescanIntervalMs,
} from '../constants/monitor-defaults.constant.js';
import type { ILoadedSchedule } from '../interfaces/i-loaded-schedule.js';
import type { IMonitorDaemonRequest } from '../interfaces/i-monitor-daemon-request.js';
import type { IMonitorModuleParts } from '../interfaces/i-monitor-module-parts.js';
import type { IMonitorRunListener } from '../interfaces/i-monitor-run-listener.js';
import type { IMonitorRunReport } from '../interfaces/i-monitor-run-report.js';
import type { CheckFileLoaderService } from './check-file-loader.service.js';
import type { MonitorRunService } from './monitor-run.service.js';
import { ScheduleService } from './schedule.service.js';

/** A report file the daemon wrote: its UTC start time with `:` as `-`, so the name is valid on every OS and sorts by time. */
const daemonReportNamePattern = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z\.html$/;

/**
 * Runs every scheduled check when it is due, until the signal aborts (`monitor daemon`, F48, design §8.3).
 *
 * @remarks
 * One process, one loop, one run at a time: the loop reads the check files and the state, waits on `ITimer` until the
 * earliest check is due (at most {@link daemonRescanIntervalMs}), then runs every due check as one `monitor run --due`.
 * Runs never overlap, because two runs would each fold their results into the state they read and lose the other's;
 * a check whose schedule fired again while its run was still going is not started twice, and those extra fires are
 * reported as `overlapSkipped` in its next run. Each completed run saves `<state dir>/reports/<UTC time>.html` and
 * keeps the newest {@link daemonReportsKept}. On abort no new run starts and the run in flight is abandoned: it sends
 * nothing and writes neither the state nor a report (`MonitorRunService`), and the promise resolves. Memory stays flat:
 * between runs the loop keeps only each check's pending `overlapSkipped` count.
 */
export class MonitorDaemonService {
  private readonly schedules = new ScheduleService();

  /**
   * @param runService - runs the due checks once, sends to Slack and writes the state and the report.
   * @param loader - reads the check files, for their schedules.
   * @param parts - the clock, the timer and the state store, which holds each check's `lastRunAt`.
   */
  constructor(
    private readonly runService: MonitorRunService,
    private readonly loader: CheckFileLoaderService,
    private readonly parts: Pick<IMonitorModuleParts, 'clock' | 'timer' | 'stateStore'>,
  ) {}

  /**
   * Runs the daemon's loop.
   *
   * @param request - the check directory, the state file, the environment and the build source.
   * @param onRun - receives each completed run's report, after its state and report file are written.
   * @param signal - ends the daemon (the CLI's first SIGINT or SIGTERM); the run in flight is abandoned.
   * @returns once `signal` has aborted and the run in flight, if any, has ended.
   * @throws whatever a run throws, such as a state file that cannot be written; the daemon ends then.
   */
  async run(
    request: IMonitorDaemonRequest,
    onRun: IMonitorRunListener,
    signal: AbortSignal,
  ): Promise<void> {
    let pendingOverlaps = new Map<string, number>();
    while (!signal.aborted) {
      const schedules = this.readSchedules(request.checkDirectory);
      const waitMs = this.resolveWaitMs(schedules, request.statePath);
      if (waitMs > 0) {
        await this.parts.timer.wait(waitMs, signal);
        continue;
      }
      const report = await this.runDueChecks(request, signal);
      if (report !== null) {
        onRun.onRun(this.applyOverlaps(report, pendingOverlaps));
        pendingOverlaps = this.countOverlaps(report, schedules);
      }
    }
  }

  /** Each scheduled check's schedule by name, from a fresh read of the check files. */
  private readSchedules(checkDirectory: string): Map<string, ILoadedSchedule> {
    return new Map(
      this.loader
        .load(checkDirectory)
        .checks.flatMap((check) =>
          check.schedule === null ? [] : [[check.file.name, check.schedule]],
        ),
    );
  }

  /**
   * How long to sleep before the next run.
   *
   * @returns `0` when a check is due now (by the same rule `--due` selects with), else the time to the earliest fire,
   *   at most {@link daemonRescanIntervalMs}.
   */
  private resolveWaitMs(
    schedules: ReadonlyMap<string, ILoadedSchedule>,
    statePath: string,
  ): number {
    const now = this.parts.clock.now();
    const lastRunByName = new Map(
      this.parts.stateStore
        .read(statePath)
        .state.checks.map((entry) => [entry.name, entry.lastRunAt]),
    );
    let waitMs = daemonRescanIntervalMs;
    for (const [name, schedule] of schedules) {
      const lastRunAt = lastRunByName.get(name);
      const lastRun = lastRunAt === undefined ? null : new Date(lastRunAt);
      if (lastRun === null || this.schedules.isDue(schedule, lastRun, now)) {
        return 0;
      }
      waitMs = Math.min(
        waitMs,
        this.schedules.nextFireAfter(schedule, lastRun).getTime() - now.getTime(),
      );
    }
    return waitMs;
  }

  /**
   * Runs every due check once, saving the report under the state file's folder.
   *
   * @returns the run's report when it completed, else `null`: an abandoned run writes no report file.
   */
  private async runDueChecks(
    request: IMonitorDaemonRequest,
    signal: AbortSignal,
  ): Promise<IMonitorRunReport | null> {
    const reportDirectory = join(dirname(request.statePath), daemonReportDirectoryName);
    const reportPath = join(
      reportDirectory,
      `${this.parts.clock.now().toISOString().replaceAll(':', '-')}.html`,
    );
    const report = await this.runService.run(
      { ...request, names: [], isDueOnly: true, reportPath },
      signal,
    );
    if (!existsSync(reportPath)) {
      return null;
    }
    this.deleteOldReports(reportDirectory);
    return report;
  }

  /** Deletes all but the newest {@link daemonReportsKept} of the daemon's report files; other files are left alone. */
  private deleteOldReports(reportDirectory: string): void {
    const reportNames = readdirSync(reportDirectory)
      .filter((name) => daemonReportNamePattern.test(name))
      .sort();
    for (const name of reportNames.slice(0, -daemonReportsKept)) {
      rmSync(join(reportDirectory, name), { force: true });
    }
  }

  /** The report with each check's `overlapSkipped` set from the fires its previous run skipped. */
  private applyOverlaps(
    report: IMonitorRunReport,
    pendingOverlaps: ReadonlyMap<string, number>,
  ): IMonitorRunReport {
    return {
      ...report,
      checks: report.checks.map((check) => ({
        ...check,
        overlapSkipped: pendingOverlaps.get(check.name) ?? 0,
      })),
    };
  }

  /**
   * Counts, for each check of a completed run, the fires that fell while it was running. The first of them is the run
   * that starts next, late; the rest are skipped.
   *
   * @returns each check's skipped fires, for its next run's `overlapSkipped`; only checks with one or more.
   */
  private countOverlaps(
    report: IMonitorRunReport,
    schedules: ReadonlyMap<string, ILoadedSchedule>,
  ): Map<string, number> {
    const startedAt = new Date(report.startedAt);
    const endedAt = this.parts.clock.now();
    const overlaps = new Map<string, number>();
    for (const { name } of report.checks) {
      const schedule = schedules.get(name);
      const fires = schedule === undefined ? 0 : this.countFires(schedule, startedAt, endedAt);
      if (fires > 1) {
        overlaps.set(name, fires - 1);
      }
    }
    return overlaps;
  }

  /** How many times the schedule fires after `startedAt`, up to and including `endedAt`. */
  private countFires(schedule: ILoadedSchedule, startedAt: Date, endedAt: Date): number {
    let fires = 0;
    let fire = this.schedules.nextFireAfter(schedule, startedAt);
    while (fire.getTime() <= endedAt.getTime()) {
      fires += 1;
      fire = this.schedules.nextFireAfter(schedule, fire);
    }
    return fires;
  }
}
