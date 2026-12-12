import { describe, expect, it } from 'vitest';

import { GlobalMonotonicClock } from './global.monotonic-clock.js';

describe('GlobalMonotonicClock', () => {
  it('measures an awaited interval', async () => {
    const clock = new GlobalMonotonicClock();
    const start = clock.nowMs();
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    expect(clock.nowMs() - start).toBeGreaterThanOrEqual(15);
  });
});
