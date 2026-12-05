import { APIError, StainlexError } from './error';
import { readLines, requireBodyChunks, type Bytes } from '../internal/decoders/line';
import { isAbortError } from '../internal/errors';
import { safeJSON } from '../internal/utils/values';

/**
 * One event of a server-sent event stream.
 *
 * `id` and `retry` hold the stream's last event ID and reconnection time as of this event, which
 * persist from the event that set them until another changes them; `null` until one is sent.
 */
export type ServerSentEvent = {
  /** The `event:` field; `null` for an event with no `event:` line. */
  event: string | null;
  /** The `data:` lines, joined with `\n`. */
  data: string;
  /** The last `id:` field seen. */
  id: string | null;
  /** The last `retry:` field seen, in milliseconds. */
  retry: number | null;
  /** The event's lines as received, comments included. */
  raw: string[];
};

/**
 * A field line of an event stream: the name before the first colon, then the value after one space.
 * The value is any text, a U+2028 or U+2029 separator included, which `.` would not match.
 */
const fieldLinePattern = /^([^:]*)(?::( ?)([\s\S]*))?$/;

/**
 * A response read as a stream of items, consumed with `for await`.
 *
 * A stream can be iterated once. Leaving the loop before the end, or calling `controller.abort()`,
 * aborts the request, so nothing reads the connection in the background; an abort ends the
 * iteration without an error.
 */
export class Stream<Item> implements AsyncIterable<Item> {
  /**
   * @param iterate - starts the one iteration the stream allows.
   * @param controller - aborts the request the stream reads.
   */
  constructor(
    private readonly iterate: () => AsyncIterator<Item>,
    readonly controller: AbortController,
  ) {}

  /**
   * Reads a `text/event-stream` response. The body is not touched until the stream is iterated.
   *
   * Each event goes through this SDK's event handlers in their declared order, and the first that
   * matches decides what happens to it; an event no handler matches is skipped. An event with no
   * `data:` line, such as an `event: ping` keep-alive, reaches no handler, so it never reaches
   * `JSON.parse`.
   */
  static fromSSEResponse<Item>(response: Response, controller: AbortController): Stream<Item> {
    async function* readEventItems(): AsyncGenerator<Item, void, undefined> {
      const events = _iterSSEMessages(response, controller);
      for await (const sse of events) {
        if (!sse.raw.some((line) => fieldLinePattern.exec(line)?.[1] === 'data')) {
          continue;
        }
        // @stainlex-slot sseEventHandlers
        yield parseEventItem<Item>(sse.data, response.headers);
        // @stainlex-slot-end
      }
    }
    return new Stream(iterateOnce(controller, readEventItems), controller);
  }

  /**
   * Reads a newline-delimited body: each non-empty line is one JSON value, which goes through this
   * SDK's line handlers in their declared order; a line no handler matches is skipped. The body is
   * not touched until the stream is iterated.
   *
   * @throws {StainlexError} when there is no body (a response's `body` may be `null`), after
   * aborting the request.
   */
  static fromReadableStream<Item>(
    readableStream: ReadableStream<Bytes> | null,
    controller: AbortController,
  ): Stream<Item> {
    const chunks = requireBodyChunks(readableStream, controller);
    async function* readLineItems(): AsyncGenerator<Item, void, undefined> {
      const lines = readLines(chunks);
      for await (const line of lines) {
        if (line === '') {
          continue;
        }
        // @stainlex-slot jsonlLineHandlers
        yield parseEventItem<Item>(line, undefined);
        // @stainlex-slot-end
      }
    }
    return new Stream(iterateOnce(controller, readLineItems), controller);
  }

  [Symbol.asyncIterator](): AsyncIterator<Item> {
    return this.iterate();
  }
}

/**
 * Wraps a stream's item reader so it runs at most once, and so the request ends with it.
 *
 * - A second iteration throws.
 * - An abort, by the caller or by a handler, ends the iteration without an error.
 * - Unless the reader ran to its end (a `done` handler drains first), the request is aborted: the
 *   caller left the loop early, a handler broke off or threw, or the body failed.
 */
function iterateOnce<Item>(
  controller: AbortController,
  readItems: () => AsyncGenerator<Item, void, undefined>,
): () => AsyncIterator<Item> {
  let isStarted = false;
  return async function* (): AsyncGenerator<Item, void, undefined> {
    if (isStarted) {
      throw new StainlexError('This stream has already been read; a stream can be iterated only once.');
    }
    isStarted = true;
    let isComplete = false;
    try {
      yield* readItems();
      isComplete = true;
    } catch (error) {
      if (!isAbortError(error)) {
        throw error;
      }
    } finally {
      if (!isComplete) {
        controller.abort();
      }
    }
  };
}

/*
 * The handler code the generator writes into the two slots above (M2-Q23) reads the event (`sse`,
 * with `sse.event` and `sse.data`) or the line (`line`), the iterator it came from (`events` or
 * `lines`), `response` and `controller`. Each handler is an `if` that ends its event:
 * - yield: `yield parseEventItem<Item>(data, headers, errorProperty?); continue;`
 * - done: `await readToEnd(events); return;`, which reads the rest of the body and yields no more;
 * - error: `throw makeEventError(data, headers, errorProperty?);`
 * - break: `controller.abort(); return;`, which ends the request without reading further;
 * - continue: `continue;`
 * An event that reaches the end of the loop body unmatched is skipped. The three helpers are
 * exported only so a fill that does not use one leaves no unused function behind.
 */

/**
 * Parses an event's data as JSON. With `errorProperty`, a parsed object whose property of that name
 * is truthy is an error instead.
 *
 * @throws {APIError} with no status, when `errorProperty` is set and truthy: its body is that
 * property when the property is an object, else the whole parsed data.
 * @internal
 */
export function parseEventItem<Item>(
  data: string,
  headers: Headers | undefined,
  errorProperty?: string,
): Item {
  const item: unknown = JSON.parse(data);
  if (errorProperty !== undefined) {
    const error = readProperty(item, errorProperty);
    const isError = Boolean(error);
    if (isError) {
      throw toAPIError(typeof error === 'object' ? error : item, headers);
    }
  }
  return item as Item;
}

/**
 * Builds the error an `error` handler throws, with no status. Its body is the data parsed as JSON,
 * or the text when it is not JSON; with `errorProperty`, it is that property instead, when the data
 * has it (F14 contract 3: the whole data otherwise).
 *
 * @internal
 */
export function makeEventError(data: string, headers: Headers | undefined, errorProperty?: string): APIError {
  const body = safeJSON(data) ?? data;
  const property = errorProperty === undefined ? undefined : readProperty(body, errorProperty);
  return toAPIError(property === undefined ? body : property, headers);
}

/**
 * Reads an iterator to its end, discarding what it gives: a `done` handler's drain.
 *
 * @internal
 */
export async function readToEnd(iterator: AsyncIterator<unknown>): Promise<void> {
  for (let next = await iterator.next(); next.done !== true; next = await iterator.next()) {
    // Each value is read and dropped.
  }
}

/** Reads one property of a parsed value, or `undefined` when it is not an object or lacks it. */
function readProperty(value: unknown, name: string): unknown {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const property: unknown = Reflect.get(value, name);
  return property;
}

/**
 * Builds a statusless `APIError` for a stream's error body: an object is its body; text is its
 * message, and any other JSON value its message as JSON.
 */
function toAPIError(body: unknown, headers: Headers | undefined): APIError {
  if (typeof body === 'object' && body !== null) {
    return new APIError(undefined, body, undefined, headers);
  }
  const message = typeof body === 'string' ? body : JSON.stringify(body);
  return new APIError(undefined, undefined, message, headers);
}

/**
 * Reads a response's body as server-sent events, as the WHATWG event-stream format defines them.
 * An event the body ends in the middle of, with no blank line after it, is discarded.
 *
 * @throws {StainlexError} when the response has no body to read, after aborting the request.
 */
export async function* _iterSSEMessages(
  response: Response,
  controller: AbortController,
): AsyncGenerator<ServerSentEvent, void, undefined> {
  const sseDecoder = new SSEDecoder();
  for await (const line of readLines(requireBodyChunks(response.body, controller))) {
    const sse = sseDecoder.decode(line);
    if (sse !== null) {
      yield sse;
    }
  }
}

/** Assembles server-sent events from a body's lines. */
class SSEDecoder {
  private event: string | null = null;
  private data: string[] = [];
  private raw: string[] = [];
  private id: string | null = null;
  private retry: number | null = null;

  /**
   * Reads one line, without its line end, and returns the event a blank line completes. A comment
   * (a line starting with `:`) has no field name and changes nothing.
   */
  decode(line: string): ServerSentEvent | null {
    if (line === '') {
      return this.dispatch();
    }
    this.raw.push(line);
    const [, field = '', , value = ''] = fieldLinePattern.exec(line) ?? [];
    this.readField(field, value);
    return null;
  }

  /** Records one field; an unknown field, an `id` holding NULL and a non-numeric `retry` are ignored. */
  private readField(field: string, value: string): void {
    if (field === 'event') {
      this.event = value;
    } else if (field === 'data') {
      this.data.push(value);
    } else if (field === 'id' && !value.includes('\0')) {
      this.id = value;
    } else if (field === 'retry' && /^\d+$/.test(value)) {
      this.retry = Number(value);
    }
  }

  /**
   * Builds the event read so far and starts the next. An event is dispatched when it has a `data:`
   * line or a non-empty `event:` line, as the reference SDK's decoder does (hypeman-ts `22f83f9d`
   * `src/core/streaming.ts`, which its `tests/streaming.test.ts` pins); so a data-less `event: ping`
   * is dispatched with empty data, where WHATWG would drop it. `Stream` skips it before its handlers.
   */
  private dispatch(): ServerSentEvent | null {
    const isDispatched = this.data.length > 0 || (this.event !== null && this.event !== '');
    const sse: ServerSentEvent = {
      event: this.event,
      data: this.data.join('\n'),
      id: this.id,
      retry: this.retry,
      raw: this.raw,
    };
    this.event = null;
    this.data = [];
    this.raw = [];
    return isDispatched ? sse : null;
  }
}
