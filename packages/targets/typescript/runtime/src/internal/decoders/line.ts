import { StainlexError } from '../../core/error';
import { ReadableStreamToAsyncIterable } from '../shims';
import { concatBytes, encodeUTF8 } from '../utils/bytes';

/** A chunk of a response body, as a runtime may hand it over. */
export type Bytes = string | ArrayBuffer | Uint8Array | null | undefined;

/** The byte of a line feed, `\n`. */
const lineFeed = 0x0a;
/** The byte of a carriage return, `\r`. */
const carriageReturn = 0x0d;
/** The byte order mark, dropped once from the start of a body. */
const byteOrderMark = '﻿';

/**
 * Splits a body that arrives in chunks into lines, as httpx's line decoder does.
 *
 * A line ends at `\n`, `\r` or `\r\n`, including a `\r\n` whose two bytes arrive in different
 * chunks. A line ended by `\r` is given only once a later `\r` or `\n` arrives, since until then
 * it cannot be told from the first half of a `\r\n` (the reference decoder's order; hypeman-ts
 * `22f83f9d` `tests/internal/decoders/line.test.ts`, "double \r"). Lines are decoded from UTF-8 only
 * once they are complete, so a character split between chunks is read whole. A byte order mark is
 * dropped from the first line only.
 */
export class LineDecoder {
  /** The bytes of the line not yet given, with the `\r` that may end it. */
  #buffer: Uint8Array = new Uint8Array();
  /** Whether no line has been given yet, so the next one may start with a byte order mark. */
  #isAtStart = true;
  readonly #textDecoder = new TextDecoder('utf-8', { ignoreBOM: true });

  /**
   * Adds a chunk and returns the lines it completes, without their line ends.
   */
  decode(chunk: Bytes): string[] {
    if (chunk === null || chunk === undefined) {
      return [];
    }
    const bytes = toUint8Array(chunk);
    if (bytes.length === 0) {
      return [];
    }
    const buffer = concatBytes([this.#buffer, bytes]);

    const lines: string[] = [];
    let lineStart = 0;
    for (let index = 0; index < buffer.length; index++) {
      const byte = buffer[index];
      if (byte === carriageReturn) {
        if (findLineEnd(buffer, index + 1) === -1) {
          break;
        }
        lines.push(this.#readLine(buffer.subarray(lineStart, index)));
        if (buffer[index + 1] === lineFeed) {
          index++;
        }
        lineStart = index + 1;
      } else if (byte === lineFeed) {
        lines.push(this.#readLine(buffer.subarray(lineStart, index)));
        lineStart = index + 1;
      }
    }
    this.#buffer = buffer.slice(lineStart);
    return lines;
  }

  /**
   * Ends the body: returns the lines still held, the last one even when it had no line end, and
   * empties the decoder.
   */
  flush(): string[] {
    if (this.#buffer.length === 0) {
      return [];
    }
    return this.decode('\n');
  }

  /** Decodes one complete line, dropping a byte order mark when it is the body's first. */
  #readLine(bytes: Uint8Array): string {
    const line = this.#textDecoder.decode(bytes);
    if (!this.#isAtStart) {
      return line;
    }
    this.#isAtStart = false;
    return line.startsWith(byteOrderMark) ? line.slice(byteOrderMark.length) : line;
  }
}

/** The index of the first `\r` or `\n` at or after `from`, or -1 when there is none. */
function findLineEnd(buffer: Uint8Array, from: number): number {
  for (let index = from; index < buffer.length; index++) {
    if (buffer[index] === lineFeed || buffer[index] === carriageReturn) {
      return index;
    }
  }
  return -1;
}

/**
 * Finds the end of the first blank line in a buffer: the index just after the first `\n\n`,
 * `\r\r` or `\r\n\r\n`, or -1 when it holds none.
 *
 * @param buffer - the bytes read so far.
 * @returns the index after the blank line, or -1.
 */
export function findDoubleNewlineIndex(buffer: Uint8Array): number {
  for (let index = 0; index + 1 < buffer.length; index++) {
    const pair = [buffer[index], buffer[index + 1]];
    if ((pair[0] === lineFeed || pair[0] === carriageReturn) && pair[1] === pair[0]) {
      return index + 2;
    }
    const isCRLFTwice =
      pair[0] === carriageReturn &&
      pair[1] === lineFeed &&
      buffer[index + 2] === carriageReturn &&
      buffer[index + 3] === lineFeed;
    if (isCRLFTwice) {
      return index + 4;
    }
  }
  return -1;
}

/**
 * Reads a body's lines as they arrive, the last one even when it has no line end.
 *
 * @internal
 */
export async function* readLines(body: AsyncIterable<Bytes>): AsyncGenerator<string, void, undefined> {
  const lineDecoder = new LineDecoder();
  for await (const chunk of body) {
    yield* lineDecoder.decode(chunk);
  }
  yield* lineDecoder.flush();
}

/**
 * Gives a response's body as an async iterable of chunks, for a reader that is about to stream it.
 *
 * @throws {StainlexError} when there is no body, after aborting the request: nothing will ever
 * arrive to read.
 * @internal
 */
export function requireBodyChunks(
  body: ReadableStream<Bytes> | null,
  controller: AbortController,
): AsyncIterable<Bytes> {
  if (body === null) {
    controller.abort();
    throw new StainlexError('The response has no body to stream.');
  }
  return ReadableStreamToAsyncIterable<Bytes>(body);
}

/** Gives a chunk as bytes, encoding a string as UTF-8. */
function toUint8Array(chunk: string | ArrayBuffer | Uint8Array): Uint8Array {
  if (typeof chunk === 'string') {
    return encodeUTF8(chunk);
  }
  return chunk instanceof ArrayBuffer ? new Uint8Array(chunk) : chunk;
}
