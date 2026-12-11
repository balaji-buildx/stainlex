import { Cron } from 'croner';
import { describe, expect, it } from 'vitest';

describe('croner@11.0.1', () => {
  it('parses a five-field UTC expression and computes the next fire time', () => {
    const job = new Cron('*/5 * * * *', { timezone: 'UTC', paused: true });

    const next = job.nextRun(new Date('2026-12-11T10:02:30.000Z'));

    expect(next?.toISOString()).toBe('2026-12-11T10:05:00.000Z');
    expect(job.nextRun(next)?.toISOString()).toBe('2026-12-11T10:10:00.000Z');
  });
});
