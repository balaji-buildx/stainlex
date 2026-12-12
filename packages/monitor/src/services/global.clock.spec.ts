import { describe, expect, it } from 'vitest';

import { GlobalClock } from './global.clock.js';

describe('GlobalClock', () => {
  it('reads the current time', () => {
    const before = Date.now();
    const reading = new GlobalClock().now().getTime();
    expect(reading).toBeGreaterThanOrEqual(before);
    expect(reading).toBeLessThanOrEqual(Date.now());
  });
});
