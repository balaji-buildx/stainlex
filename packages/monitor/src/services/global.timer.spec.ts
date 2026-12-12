import { describe, expect, it, vi } from 'vitest';

import { GlobalTimer } from './global.timer.js';

describe('GlobalTimer', () => {
  it('waits and ends early on abort', async () => {
    vi.useFakeTimers();
    try {
      const timer = new GlobalTimer();
      const controller = new AbortController();
      let isDone = false;
      const waiting = timer.wait(1000, controller.signal).then(() => {
        isDone = true;
      });
      await vi.advanceTimersByTimeAsync(999);
      expect(isDone).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await waiting;
      expect(isDone).toBe(true);

      const aborted = new AbortController();
      const early = timer.wait(60_000, aborted.signal);
      aborted.abort();
      await early;
      await timer.wait(60_000, aborted.signal);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
