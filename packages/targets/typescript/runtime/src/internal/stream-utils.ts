import type { ReadableStream } from './shim-types';

/**
 * Reads a `ReadableStream` as an async iterator of its chunks, on every runtime, including those
 * whose streams are not async-iterable themselves.
 *
 * The stream stays locked to this reader until the iteration settles. Ending the iteration early
 * (leaving a `for await` loop, or calling `return()`) cancels the stream, so nothing reads it in the
 * background and its connection is released; a stream that ended or failed is not cancelled again.
 */
export async function* ReadableStreamToAsyncIterable<T>(
  stream: ReadableStream<T>,
): AsyncGenerator<T, void, undefined> {
  const reader = stream.getReader();
  let isSettled = false;
  try {
    for (;;) {
      const chunk = await reader.read().catch((error: unknown) => {
        isSettled = true;
        throw error;
      });
      if (chunk.done) {
        isSettled = true;
        return;
      }
      yield chunk.value;
    }
  } finally {
    if (!isSettled) {
      await reader.cancel();
    }
    reader.releaseLock();
  }
}

/**
 * Streams the items of an iterable or async iterable as a `ReadableStream`, pulling one item each
 * time the stream wants more. Cancelling the stream ends the iterator, so a generator runs its
 * `finally` blocks.
 */
export function ReadableStreamFrom<T>(iterable: Iterable<T> | AsyncIterable<T>): ReadableStream<T> {
  const iterator: Iterator<T> | AsyncIterator<T> =
    Symbol.asyncIterator in iterable ? iterable[Symbol.asyncIterator]() : iterable[Symbol.iterator]();
  return new globalThis.ReadableStream<T>({
    async pull(controller): Promise<void> {
      const item = await iterator.next();
      if (item.done === true) {
        controller.close();
      } else {
        controller.enqueue(item.value);
      }
    },
    async cancel(): Promise<void> {
      await iterator.return?.();
    },
  });
}
