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
