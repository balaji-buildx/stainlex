import { describe, expect, it } from 'vitest';

import { GlobalRandom } from './global.random.js';

describe('GlobalRandom', () => {
  it('draws distinct values', () => {
    const random = new GlobalRandom();
    const draws = Array.from({ length: 20 }, () => random.nextFloat());
    expect(new Set(draws).size).toBe(20);
    expect(draws.every((draw) => draw >= 0 && draw < 1)).toBe(true);
  });
});
