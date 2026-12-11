import { existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  daemonReportDirectoryName,
  daemonReportsKept,
  daemonRescanIntervalMs,
} from '../constants/monitor-defaults.constant.js';
import type { IDaemonPassMemory } from '../interfaces/i-daemon-pass-memory.js';
import type { IDaemonPassScope } from '../interfaces/i-daemon-pass-scope.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { ILoadedSchedule } from '../interfaces/i-loaded-schedule.js';
import type { IMonitorDaemonRequest } from '../interfaces/i-monitor-daemon-request.js';
import type { IMonitorModuleParts } from '../interfaces/i-monitor-module-parts.js';
import type { IMonitorRunListener } from '../interfaces/i-monitor-run-listener.js';
import type { IMonitorRunReport } from '../interfaces/i-monitor-run-report.js';
import type { CheckFileLoaderService } from './check-file-loader.service.js';
import type { MonitorRunService } from './monitor-run.service.js';
import { ScheduleService } from './schedule.service.js';
import { SecretRedactionService } from './secret-redaction.service.js';

/** A report file the daemon wrote: its UTC start time with `:` as `-`, so the name is valid on every OS and sorts by time. */
const daemonReportNamePattern = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z\.html$/;

/**
 * Runs every scheduled check when it is due, until the signal aborts (`monitor daemon`, F48, design §8.3).
 *
 * @remarks
 * One process, one loop, one run at a time. Each pass reads the check files and the state, works out every check's
 * next fire exactly from its schedule (no CI slack), waits on `ITimer` until the earliest (at most
 * {@link daemonRescanIntervalMs}, so a new or edited check is picked up), then runs the checks whose fire has come as
 * one run. Runs never overlap, because two runs would each fold their results into the state they read and lose the
 * other's. A check is never started twice: the fires that fell while its run was going are skipped, its next run
 * waits for the first fire after that run ended (so its phase never drifts), and reports them as `overlapSkipped`,
 * which its missed runs then leave out. Each completed run saves `<state dir>/reports/<UTC time>.html` and keeps the
 * newest {@link daemonReportsKept}. A failed pass is reported through the listener, redacted; the daemon waits a
 * rescan interval and goes on, never retrying the failed fire. On abort no new run starts and the run in flight is
 * abandoned unless Slack already accepted its message (`MonitorRunService`'s commit point); the promise resolves.
 * Memory stays flat: between passes the daemon keeps at most one entry per check.
 */
export class MonitorDaemonService {
  private readonly schedules = new ScheduleService();

  private readonly redaction = new SecretRedactionService();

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
   * @param onRun - receives each completed run's report, after its state and report file are written, and each
   *   failed pass.
   * @param signal - ends the daemon (the CLI's first SIGINT or SIGTERM); the run in flight is abandoned.
   * @returns once `signal` has aborted and the run in flight, if any, has ended; a failed pass never ends it.
   */
  async run(
    request: IMonitorDaemonRequest,
    onRun: IMonitorRunListener,
    signal: AbortSignal,
  ): Promise<void> {
    const scope: IDaemonPassScope = { request, onRun, signal };
    let memory: IDaemonPassMemory = {
      coveredUntilByName: new Map(),
      failedAt: null,
      overlapSkippedByName: new Map(),
    };
    while (!signal.aborted) {
      memory = await this.runPassSafely(scope, memory);
    }
  }

  /**
   * One pass; an error is reported through the listener, then the daemon waits a rescan interval.
   *
   * @returns what the next pass needs; after a failure, with `failedAt` set so the failed fire is not retried.
   */
  private async runPassSafely(
    scope: IDaemonPassScope,
    memory: IDaemonPassMemory,
  ): Promise<IDaemonPassMemory> {
    let secretNames: string[] = [];
    try {
      const checks = this.loader.load(scope.request.checkDirectory).checks;
      secretNames = checks.flatMap((check) => [...check.environmentNames]);
      return await this.runPass(scope, memory, checks);
    } catch (error) {
      if (scope.signal.aborted) {
        return memory;
      }
      const failedAt = this.parts.clock.now();
      const reason = error instanceof Error ? error.message : String(error);
      scope.onRun.onPassFailed(
        this.redaction.redact(
          `${failedAt.toISOString()} The daemon's pass failed; it goes on at the next fire: ${reason}`,
          this.redaction.buildRedactionSet(scope.request.environment, secretNames),
        ),
      );
      await this.parts.timer.wait(daemonRescanIntervalMs, scope.signal);
      return { ...memory, failedAt };
    }
  }

  /**
   * Waits for the earliest fire, or runs the checks whose fire has come.
   *
   * @returns what the next pass needs.
   */
  private async runPass(
    scope: IDaemonPassScope,
    memory: IDaemonPassMemory,
    checks: readonly ILoadedCheck[],
  ): Promise<IDaemonPassMemory> {
    const schedules = new Map<string, ILoadedSchedule>();
    for (const check of checks) {
      if (check.schedule !== null) {
        schedules.set(check.file.name, check.schedule);
      }
    }
    const now = this.parts.clock.now().getTime();
    const nextFires = this.resolveNextFires(schedules, scope.request.statePath, memory);
    const dueNames = [...nextFires]
      .filter(([, fire]) => fire === null || fire.getTime() <= now)
      .map(([name]) => name);
    if (dueNames.length === 0) {
      await this.parts.timer.wait(this.resolveWaitMs(nextFires, now), scope.signal);
      return memory;
    }
    const report = await this.runDueChecks(scope, dueNames, memory.overlapSkippedByName);
    if (report === null) {
      return memory;
    }
    scope.onRun.onRun(report);
    return this.rememberRun(memory, report, schedules);
  }

  /**
   * Each scheduled check's next fire, from its `lastRunAt` in the state.
   *
   * @returns by check name, the first fire after `lastRunAt` that is later than the check's covered time; `null` for
   *   a check that has never run and is not covered, which is due now.
   */
  private resolveNextFires(
    schedules: ReadonlyMap<string, ILoadedSchedule>,
    statePath: string,
    memory: IDaemonPassMemory,
  ): Map<string, Date | null> {
    const lastRunByName = new Map(
      this.parts.stateStore
        .read(statePath)
        .state.checks.map((entry) => [entry.name, new Date(entry.lastRunAt)]),
    );
    const nextFires = new Map<string, Date | null>();
    for (const [name, schedule] of schedules) {
      const coveredUntil = this.resolveCoveredUntil(name, memory);
      const lastRunAt = lastRunByName.get(name);
      if (lastRunAt === undefined) {
        nextFires.set(
          name,
          coveredUntil === null ? null : this.schedules.nextFireAfter(schedule, coveredUntil),
        );
        continue;
      }
      let fire = this.schedules.nextFireAfter(schedule, lastRunAt);
      while (coveredUntil !== null && fire.getTime() <= coveredUntil.getTime()) {
        fire = this.schedules.nextFireAfter(schedule, fire);
      }
      nextFires.set(name, fire);
    }
    return nextFires;
  }

  /** The time to the earliest next fire, at most {@link daemonRescanIntervalMs}; every fire given is after `now`. */
  private resolveWaitMs(nextFires: ReadonlyMap<string, Date | null>, now: number): number {
    return Math.min(
      daemonRescanIntervalMs,
      ...[...nextFires.values()].map((fire) => (fire?.getTime() ?? now) - now),
    );
  }

  /** The later of when the check's last completed run ended and when the last failed pass ended; `null` for neither. */
  private resolveCoveredUntil(name: string, memory: IDaemonPassMemory): Date | null {
    const ranUntil = memory.coveredUntilByName.get(name) ?? null;
    if (ranUntil === null || memory.failedAt === null) {
      return ranUntil ?? memory.failedAt;
    }
    return ranUntil.getTime() > memory.failedAt.getTime() ? ranUntil : memory.failedAt;
  }

  /**
   * Runs the named checks once, saving the report under the state file's folder.
   *
   * @returns the run's report when it completed (its state written), else `null` for an abandoned run.
   */
  private async runDueChecks(
    scope: IDaemonPassScope,
    dueNames: string[],
    overlapSkippedByName: ReadonlyMap<string, number>,
  ): Promise<IMonitorRunReport | null> {
    const { request, signal } = scope;
    const reportDirectory = join(dirname(request.statePath), daemonReportDirectoryName);
    const reportPath = join(
      reportDirectory,
      `${this.parts.clock.now().toISOString().replaceAll(':', '-')}.html`,
    );
    const report = await this.runService.run(
      { ...request, names: dueNames, isDueOnly: false, reportPath, overlapSkippedByName },
      signal,
    );
    if (signal.aborted && !this.isStateWritten(report, request.statePath)) {
      return null;
    }
    if (existsSync(reportPath)) {
      this.deleteOldReports(reportDirectory);
    }
    return report;
  }

  /** Whether the run wrote its state: a check of the report has the run's start as its `lastRunAt`. */
  private isStateWritten(report: IMonitorRunReport, statePath: string): boolean {
    const names = new Set(report.checks.map(({ name }) => name));
    return this.parts.stateStore
      .read(statePath)
      .state.checks.some((entry) => names.has(entry.name) && entry.lastRunAt === report.startedAt);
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

  /**
   * Folds a completed run into the memory: each of its checks is covered until now, and the fires that fell while it
   * ran become its pending `overlapSkipped`. Checks no longer scheduled are dropped.
   *
   * @returns the memory for the next pass.
   */
  private rememberRun(
    memory: IDaemonPassMemory,
    report: IMonitorRunReport,
    schedules: ReadonlyMap<string, ILoadedSchedule>,
  ): IDaemonPassMemory {
    const startedAt = new Date(report.startedAt);
    const endedAt = this.parts.clock.now();
    const ranNames = new Set(report.checks.map(({ name }) => name));
    const coveredUntilByName = new Map<string, Date>();
    const overlapSkippedByName = new Map<string, number>();
    for (const [name, schedule] of schedules) {
      const isRan = ranNames.has(name);
      const coveredUntil = isRan ? endedAt : memory.coveredUntilByName.get(name);
      if (coveredUntil !== undefined) {
        coveredUntilByName.set(name, coveredUntil);
      }
      const skipped = isRan
        ? this.countFires(schedule, startedAt, endedAt)
        : (memory.overlapSkippedByName.get(name) ?? 0);
      if (skipped > 0) {
        overlapSkippedByName.set(name, skipped);
      }
    }
    return { ...memory, coveredUntilByName, overlapSkippedByName };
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
