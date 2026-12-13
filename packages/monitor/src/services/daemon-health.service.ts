import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import {
  daemonHealthCeilingMs,
  daemonHealthFileName,
} from '../constants/daemon-health.constant.js';
import type { IDaemonHealth } from '../interfaces/i-daemon-health.js';
import type { ILoadedSchedule } from '../interfaces/i-loaded-schedule.js';
import { ScheduleService } from './schedule.service.js';

/**
 * Writes the daemon's health file and works out when it goes stale (D-9).
 *
 * @remarks
 * The file lives beside the state file, is written to `<file>.tmp` and renamed so a reader never sees half a file, and
 * is never read by the daemon.
 */
export class DaemonHealthService {
  private readonly schedules = new ScheduleService();

  /**
   * Writes the health file, replacing it whole.
   *
   * @param statePath - the state file; the health file goes in its directory, which is created when missing.
   * @param health - what to write.
   * @returns once the file is in place; rejects with the file system's error when it cannot be written.
   */
  async record(statePath: string, health: IDaemonHealth): Promise<void> {
    const path = join(dirname(statePath), daemonHealthFileName);
    const temporaryPath = `${path}.tmp`;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(temporaryPath, `${JSON.stringify(health, null, 2)}\n`, 'utf8');
    await rename(temporaryPath, path);
  }

  /**
   * When the daemon counts as hung unless it has written again.
   *
   * @param now - the time of the write, from `IClock`.
   * @param schedules - the schedules of the checks the daemon runs.
   * @param runWorstCaseMs - the longest the run about to start may take; `0` outside a run.
   * @returns `now` plus the lesser of twice the shortest schedule and {@link daemonHealthCeilingMs} (the ceiling alone
   *   with no schedule), plus `runWorstCaseMs`.
   */
  resolveStaleAfter(
    now: Date,
    schedules: readonly ILoadedSchedule[],
    runWorstCaseMs: number,
  ): Date {
    const intervals = schedules.map((schedule) => this.schedules.intervalMs(schedule, now));
    const graceMs = Math.min(2 * Math.min(...intervals), daemonHealthCeilingMs);
    return new Date(now.getTime() + graceMs + runWorstCaseMs);
  }
}
