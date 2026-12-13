import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import type { ILoadedSchedule } from '../interfaces/i-loaded-schedule.js';
import { DaemonHealthService } from './daemon-health.service.js';

const now = new Date('2026-01-01T00:00:00.000Z');
const everyMinute: ILoadedSchedule = { everyMs: 60_000, cron: null };
const everyHour: ILoadedSchedule = { everyMs: 3_600_000, cron: null };

describe('DaemonHealthService (D-9)', () => {
  const service = new DaemonHealthService();

  it('sets staleAfter to twice the shortest schedule, at most five minutes', () => {
    expect(service.resolveStaleAfter(now, [everyHour, everyMinute], 0).toISOString()).toBe(
      '2026-01-01T00:02:00.000Z',
    );
    expect(service.resolveStaleAfter(now, [everyHour], 0).toISOString()).toBe(
      '2026-01-01T00:05:00.000Z',
    );
    expect(service.resolveStaleAfter(now, [], 0).toISOString()).toBe('2026-01-01T00:05:00.000Z');
  });

  it("extends staleAfter by the run's worst case before a run", () => {
    expect(service.resolveStaleAfter(now, [everyMinute], 600_000).toISOString()).toBe(
      '2026-01-01T00:12:00.000Z',
    );
  });

  it('writes the file beside the state, whole, leaving no temporary file', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'daemon-health-'));
    const health = { writtenAt: now.toISOString(), staleAfter: '2026-01-01T00:02:00.000Z' };
    await service.record(join(directory, 'state', 'state.json'), health);

    const files = readdirSync(join(directory, 'state'));
    expect(files).toEqual(['daemon-health.json']);
    expect(JSON.parse(readFileSync(join(directory, 'state', files[0] ?? ''), 'utf8'))).toEqual(
      health,
    );
  });
});
