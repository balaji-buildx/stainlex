import { StainlexError } from '../../core/error';
import { ReadableStreamToAsyncIterable } from '../shims';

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
 * chunks. Lines are decoded from UTF-8 only once they are complete, so a character split between
 * chunks is read whole. A byte order mark is dropped from the first line only.
 */
export class LineDecoder {
  /** The bytes of the line not yet ended. */
  #buffer: Uint8Array = new Uint8Array();
  /** Whether the last bytes seen were `\r`, so a `\n` that opens the next chunk ends no second line. */
  #endedInCarriageReturn = false;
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
    let bytes = toUint8Array(chunk);
    if (bytes.length === 0) {
      return [];
    }
    if (this.#endedInCarriageReturn && bytes[0] === lineFeed) {
      bytes = bytes.subarray(1);
    }
    this.#endedInCarriageReturn = false;
    const buffer = new Uint8Array(this.#buffer.length + bytes.length);
    buffer.set(this.#buffer);
    buffer.set(bytes, this.#buffer.length);

    const lines: string[] = [];
    let lineStart = 0;
    for (let index = 0; index < buffer.length; index++) {
      const byte = buffer[index];
      if (byte !== lineFeed && byte !== carriageReturn) {
        continue;
      }
      lines.push(this.#readLine(buffer.subarray(lineStart, index)));
      if (byte === carriageReturn) {
        if (index + 1 === buffer.length) {
          this.#endedInCarriageReturn = true;
        } else if (buffer[index + 1] === lineFeed) {
          index++;
        }
      }
      lineStart = index + 1;
    }
    this.#buffer = buffer.slice(lineStart);
    return lines;
  }

  /**
   * Ends the body: returns the last line when it had no line end, and empties the decoder.
   */
  flush(): string[] {
    if (this.#buffer.length === 0) {
      return [];
    }
    const line = this.#readLine(this.#buffer);
    this.#buffer = new Uint8Array();
    return [line];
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
 * @throws {StainlexError} when the response has no body, after aborting the request: nothing will
 * ever arrive to read.
 * @internal
 */
export function requireBodyChunks(response: Response, controller: AbortController): AsyncIterable<Bytes> {
  if (response.body === null) {
    controller.abort();
    throw new StainlexError('The response has no body to stream.');
  }
  return ReadableStreamToAsyncIterable<Bytes>(response.body);
}

/** Gives a chunk as bytes, encoding a string as UTF-8. */
function toUint8Array(chunk: string | ArrayBuffer | Uint8Array): Uint8Array {
  if (typeof chunk === 'string') {
    return new TextEncoder().encode(chunk);
  }
  return chunk instanceof ArrayBuffer ? new Uint8Array(chunk) : chunk;
}
