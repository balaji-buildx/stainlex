import { describe, expect, it } from 'vitest';

import { resolveJestWorkerCount } from './jest-worker-count.constant.js';

describe('resolveJestWorkerCount', () => {
  it.each([
    [1, 1],
    [2, 1],
    [3, 2],
    [5, 4],
    [16, 4],
  ])("on %i CPUs runs %i Jest workers, never more than Jest's own default", (cpuCount, workers) => {
    expect(resolveJestWorkerCount(cpuCount)).toBe(workers);
  });
});
