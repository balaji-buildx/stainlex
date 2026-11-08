import { describe, expect, it } from 'vitest';

import { SendQueue } from './send-queue';

describe('SendQueue', () => {
  it('flushes its messages as JSON, in the order they were queued, and empties', () => {
    const queue = new SendQueue<{ n: number }>();
    queue.enqueue({ n: 1 });
    queue.enqueue({ n: 2 });
    const sent: string[] = [];

    queue.flush((data) => sent.push(data));

    expect(sent).toEqual(['{"n":1}', '{"n":2}']);
    expect(queue.drain()).toEqual([]);
  });

  it('refuses a message that would take a non-empty queue past its limit in UTF-8 bytes', () => {
    const queue = new SendQueue<string>(10);
    // '"é"' is 4 UTF-8 bytes; two of them fit in 10, a third does not.
    expect(queue.enqueue('é')).toBe(true);
    expect(queue.enqueue('é')).toBe(true);
    expect(queue.enqueue('é')).toBe(false);

    expect(queue.drain()).toEqual(['é', 'é']);
  });

  it('accepts one oversized message into an empty queue', () => {
    const queue = new SendQueue<string>(2);

    expect(queue.enqueue('longer than the limit')).toBe(true);
    expect(queue.enqueue('x')).toBe(false);
  });

  it('keeps the failed message and those after it when a send throws, and rethrows', () => {
    const queue = new SendQueue<number>();
    [1, 2, 3].forEach((n) => queue.enqueue(n));
    const failure = new Error('socket gone');

    expect(() =>
      queue.flush((data) => {
        if (data === '2') {
          throw failure;
        }
      }),
    ).toThrow(failure);
    expect(queue.drain()).toEqual([2, 3]);
  });

  it('frees the bytes of what it flushed', () => {
    const queue = new SendQueue<string>(8);
    // '"ab"' is 4 bytes, so two fit in 8 only once the first flush gave its bytes back.
    queue.enqueue('ab');
    queue.flush(() => undefined);
    queue.enqueue('ab');

    expect(queue.enqueue('ab')).toBe(true);
  });
});
