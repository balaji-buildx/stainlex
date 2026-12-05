import { describe, expect, it } from 'vitest';

import { StainlexError } from './error';
import { _iterSSEMessages, Stream, type ServerSentEvent } from './streaming';

/** Builds an SSE response whose body is the text given. */
function buildSSEResponse(text: string): Response {
  return new Response(text, { headers: { 'content-type': 'text/event-stream' } });
}

/** Collects every item an async iterable yields. */
async function collect<T>(items: AsyncIterable<T>): Promise<T[]> {
  const collected: T[] = [];
  for await (const item of items) {
    collected.push(item);
  }
  return collected;
}

/** Reads every server-sent event of a body. */
function readEvents(text: string): Promise<ServerSentEvent[]> {
  return collect(_iterSSEMessages(buildSSEResponse(text), new AbortController()));
}

describe('the SSE decoder', () => {
  it('multi-line data joins with \\n', async () => {
    const [event] = await readEvents('event: note\ndata: one\ndata: two\n\n');

    expect(event).toMatchObject({ event: 'note', data: 'one\ntwo' });
  });

  it('a comment line is ignored', async () => {
    const events = await readEvents(': keep-alive\n\ndata: {"n":1}\n: aside\n\n');

    expect(events.map(({ data }) => data)).toEqual(['{"n":1}']);
  });

  it('retry and id are read', async () => {
    const events = await readEvents('id: 7\nretry: 1500\ndata: a\n\nretry: soon\ndata: b\n\n');

    expect(events.map(({ id, retry }) => ({ id, retry }))).toEqual([
      { id: '7', retry: 1500 },
      { id: '7', retry: 1500 },
    ]);
  });

  it('CRLF splits like LF, and a bare CR too', async () => {
    const lf = await readEvents('event: a\ndata: 1\n\ndata: 2\n\n');
    const crlf = await readEvents('event: a\r\ndata: 1\r\n\r\ndata: 2\r\n\r\n');
    const cr = await readEvents('event: a\rdata: 1\r\rdata: 2\r\r');

    expect(crlf).toEqual(lf);
    expect(cr).toEqual(lf);
  });

  it('removes one leading space of a value, reads a field with no colon as empty, and leaves an event with no event line null', async () => {
    const [event] = await readEvents('data:  padded\ndata\n\n');

    expect(event).toMatchObject({ event: null, data: ' padded\n' });
  });

  it('hypeman-ts-22f83f9d H1: an event: line with no data: line is dispatched, with empty data; an empty event: line is not', async () => {
    const events = await readEvents('event: ping\n\nevent:\n\nevent: note\ndata: 1\n\n');

    expect(events.map(({ event, data }) => ({ event, data }))).toEqual([
      { event: 'ping', data: '' },
      { event: 'note', data: '1' },
    ]);
  });

  it('hypeman-ts-22f83f9d H1: a value holding a U+2028 line separator is read whole', async () => {
    const [event] = await readEvents('data: {"content": " "}\n\n');

    expect(event?.data).toBe('{"content": " "}');
  });

  it('a leading BOM is dropped, only at the start of the stream', async () => {
    const events = await readEvents('﻿data: 1\n\n﻿data: 2\n\ndata: 3\n\n');

    expect(events.map(({ data }) => data)).toEqual(['1', '3']);
  });
});

describe('Stream', () => {
  it('a data-less keep-alive neither reaches JSON.parse nor ends the default stream', async () => {
    const response = buildSSEResponse('data: 1\n\nevent: ping\n\ndata: 2\n\n');

    expect(await collect(Stream.fromSSEResponse(response, new AbortController()))).toEqual([1, 2]);
  });

  it('three data events and a blank line yield three items', async () => {
    const response = buildSSEResponse('data: {"n":1}\n\ndata: {"n":2}\n\ndata: {"n":3}\n\n');
    const stream = Stream.fromSSEResponse<{ n: number }>(response, new AbortController());

    expect(await collect(stream)).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
  });

  it('a consumed stream throws on second iteration', async () => {
    const stream = Stream.fromSSEResponse(buildSSEResponse('data: 1\n\n'), new AbortController());

    await collect(stream);

    await expect(collect(stream)).rejects.toThrow(StainlexError);
  });

  it('reading to the end leaves the controller unaborted', async () => {
    const controller = new AbortController();
    await collect(Stream.fromSSEResponse(buildSSEResponse('data: 1\n\n'), controller));

    expect(controller.signal.aborted).toBe(false);
  });

  it('leaving the loop early aborts the request', async () => {
    const controller = new AbortController();
    const stream = Stream.fromSSEResponse(buildSSEResponse('data: 1\n\ndata: 2\n\n'), controller);

    for await (const item of stream) {
      expect(item).toBe(1);
      break;
    }

    expect(controller.signal.aborted).toBe(true);
  });

  it('controller.abort() ends iteration without an error', async () => {
    const controller = new AbortController();
    // As fetch does, an abort errors the body with an AbortError.
    const body = new ReadableStream<Uint8Array>(
      {
        start(stream): void {
          controller.signal.addEventListener('abort', () => {
            stream.error(new DOMException('This operation was aborted', 'AbortError'));
          });
        },
        pull(stream): void {
          stream.enqueue(new TextEncoder().encode('data: 1\n\n'));
        },
      },
      { highWaterMark: 0 },
    );
    const items: unknown[] = [];
    const stream = Stream.fromSSEResponse(new Response(body), controller);

    for await (const item of stream) {
      items.push(item);
      controller.abort();
    }

    expect(items).toEqual([1]);
  });

  it('a response with no body aborts the request and throws', async () => {
    const controller = new AbortController();
    const stream = Stream.fromSSEResponse(new Response(null), controller);

    await expect(collect(stream)).rejects.toThrow(StainlexError);
    expect(controller.signal.aborted).toBe(true);
  });

  it('fromReadableStream yields each non-empty JSON line', async () => {
    const { body } = new Response('{"n":1}\n\n{"n":2}\n');
    const stream = Stream.fromReadableStream<{ n: number }>(body, new AbortController());

    expect(await collect(stream)).toEqual([{ n: 1 }, { n: 2 }]);
  });

  it('fromReadableStream of a response with no body aborts the request and throws', () => {
    const controller = new AbortController();

    expect(() => Stream.fromReadableStream(new Response(null).body, controller)).toThrow(StainlexError);
    expect(controller.signal.aborted).toBe(true);
  });
});
