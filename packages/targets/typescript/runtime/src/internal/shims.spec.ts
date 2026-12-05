import { describe, expect, it } from 'vitest';

import { ReadableStreamFrom, ReadableStreamToAsyncIterable } from './shims';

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

describe('ReadableStreamFrom', () => {
  it('hypeman-ts-22f83f9d H1: streams an iterable or async iterable, and cancelling ends the iterator', async () => {
    const generate = async function* (): AsyncGenerator<string> {
      await Promise.resolve();
      yield 'c';
      yield 'd';
    };
    const read = async (stream: ReadableStream<string>): Promise<string[]> => {
      const chunks: string[] = [];
      for await (const chunk of ReadableStreamToAsyncIterable(stream)) {
        chunks.push(chunk);
      }
      return chunks;
    };

    expect(await read(ReadableStreamFrom(['a', 'b']))).toEqual(['a', 'b']);
    expect(await read(ReadableStreamFrom(generate()))).toEqual(['c', 'd']);

    let isReturned = false;
    const iterator: Iterator<string> & Iterable<string> = {
      next: () => ({ done: false, value: 'x' }),
      return: () => {
        isReturned = true;
        return { done: true, value: undefined };
      },
      [Symbol.iterator]() {
        return this;
      },
    };
    await ReadableStreamFrom(iterator).cancel();
    expect(isReturned).toBe(true);
  });
});
