import { describe, expect, it } from 'vitest';

import { ReadableStreamToAsyncIterable } from './shims';

describe('ReadableStreamToAsyncIterable', () => {
  it('yields every chunk of the stream in order, then ends', async () => {
    const stream = new ReadableStream<string>({
      start(controller): void {
        controller.enqueue('a');
        controller.enqueue('b');
        controller.close();
      },
    });
    const chunks: string[] = [];
    for await (const chunk of ReadableStreamToAsyncIterable(stream)) {
      chunks.push(chunk);
    }

    expect(chunks).toEqual(['a', 'b']);
  });

  it('return() cancels the stream', async () => {
    let cancelled = false;
    const stream = new ReadableStream<string>({
      pull(controller): void {
        controller.enqueue('x');
      },
      cancel(): void {
        cancelled = true;
      },
    });
    const iterator = ReadableStreamToAsyncIterable(stream);

    await iterator.next();
    await iterator.return();

    expect(cancelled).toBe(true);
  });
});
