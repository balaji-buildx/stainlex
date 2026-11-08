import { describe, expect, it, vi } from 'vitest';

import { sleep } from './sleep';

describe('sleep', () => {
  it('resolves once the delay has passed', async () => {
    vi.useFakeTimers();
    const done = vi.fn();
    const waiting = sleep(100).then(done);

    await vi.advanceTimersByTimeAsync(99);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await waiting;

    expect(done).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
