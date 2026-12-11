import { describe, expect, it } from 'vitest';

import type { ILoadedSchedule } from '../interfaces/i-loaded-schedule.js';
import { ScheduleInvalidException } from '../exceptions/schedule-invalid.exception.js';
import { ScheduleService } from './schedule.service.js';

const schedules = new ScheduleService();
const cron = (expression: string): ILoadedSchedule => ({ everyMs: null, cron: expression });
const every = (everyMs: number): ILoadedSchedule => ({ everyMs, cron: null });

describe('ScheduleService', () => {
  it('fires 3-59/5 at minute 3 and 8', () => {
    const first = schedules.nextFireAfter(cron('3-59/5 * * * *'), new Date('2026-12-11T10:00:00Z'));
    const second = schedules.nextFireAfter(cron('3-59/5 * * * *'), first);
    expect(first.toISOString()).toBe('2026-12-11T10:03:00.000Z');
    expect(second.toISOString()).toBe('2026-12-11T10:08:00.000Z');
  });

  it('is due at 4 min 50 s for a 5-minute check', () => {
    const lastRunAt = new Date('2026-12-11T10:00:00Z');
    expect(schedules.isDue(every(300_000), lastRunAt, new Date('2026-12-11T10:04:50Z'))).toBe(true);
    expect(schedules.isDue(every(300_000), lastRunAt, new Date('2026-12-11T10:04:29Z'))).toBe(
      false,
    );
    expect(schedules.isDue(cron('*/5 * * * *'), lastRunAt, new Date('2026-12-11T10:04:50Z'))).toBe(
      true,
    );
    expect(schedules.isDue(every(300_000), null, new Date('2026-12-11T10:00:00Z'))).toBe(true);
  });

  it('derives the cron interval from the next two fires', () => {
    const after = new Date('2026-12-11T10:00:00Z');
    expect(schedules.intervalMs(cron('3-59/5 * * * *'), after)).toBe(300_000);
    expect(schedules.intervalMs(cron('0 */6 * * *'), after)).toBe(21_600_000);
    expect(schedules.intervalMs(every(120_000), after)).toBe(120_000);
  });

  it('refuses 0 0 31 2 *, which never fires', () => {
    expect(schedules.validateCron('0 0 31 2 *')).toMatch(/never fires/);
    expect(() => schedules.nextFireAfter(cron('0 0 31 2 *'), new Date())).toThrow(
      ScheduleInvalidException,
    );
  });

  it('refuses what is outside five numeric fields and accepts the rest', () => {
    expect(schedules.validateCron('*/5 * * *')).toMatch(/five fields/);
    expect(schedules.validateCron('0 0 * * * *')).toMatch(/five fields/);
    expect(schedules.validateCron('0 0 L * *')).toMatch(/numbers/);
    expect(schedules.validateCron('0 0 * * MON')).toMatch(/numbers/);
    expect(schedules.validateCron('0 0 * * 1#2')).toMatch(/numbers/);
    expect(schedules.validateCron('61 * * * *')).not.toBeNull();
    expect(schedules.validateCron('0 0 29 2 *')).toBeNull();
    expect(schedules.validateCron('3-59/5 * * * *')).toBeNull();
    expect(schedules.validateCron('0,30 9-17 * * 1-5')).toBeNull();
  });
});
