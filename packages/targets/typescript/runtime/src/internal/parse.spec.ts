import { describe, expect, it, vi } from 'vitest';

import { BaseStainlexClient } from '../client-base';
import { Stream } from '../core/streaming';
import { JSONLDecoder } from './decoders/jsonl';
import { defaultParseResponse, type APIResponseProps } from './parse';
import type { FinalRequestOptions } from './request-options';

const client = new BaseStainlexClient({ apiKey: 'key', baseURL: 'https://api.example.invalid' });

/** Builds the props of a sent request with the options and body given. */
function buildProps(options: FinalRequestOptions, body: string): APIResponseProps {
  return { response: new Response(body), options, controller: new AbortController() };
}

/** A `Stream` subclass, to tell `__streamClass` apart from the default. */
class TaggedStream<Item> extends Stream<Item> {}

describe('defaultParseResponse with stream', () => {
  it('stream: true gives a Stream over the response, with its body still unread', async () => {
    const props = buildProps({ method: 'post', path: '/x', stream: true }, 'data: {"n":1}\n\n');

    const parsed = await defaultParseResponse<Stream<{ n: number }>>(client, props);

    expect(parsed).toBeInstanceOf(Stream);
    expect(props.response.bodyUsed).toBe(false);
    const items: unknown[] = [];
    for await (const item of parsed) {
      items.push(item);
    }
    expect(items).toEqual([{ n: 1 }]);
  });

  it('__streamClass builds the stream with that class', async () => {
    const fromSSEResponse = vi.spyOn(TaggedStream, 'fromSSEResponse');
    const props = buildProps(
      { method: 'post', path: '/x', stream: true, __streamClass: TaggedStream },
      'data: 1\n\n',
    );

    await defaultParseResponse(client, props);

    expect(fromSSEResponse).toHaveBeenCalledWith(props.response, props.controller);
  });

  it('an unread stream leaves the body to JSONLDecoder.fromResponse (MB-1)', async () => {
    const props = buildProps({ method: 'get', path: '/x', stream: true }, '{"n":1}\n{"n":2}\n');

    await defaultParseResponse(client, props);
    const decoder = JSONLDecoder.fromResponse(props.response, props.controller);
    const items: unknown[] = [];
    for await (const item of decoder) {
      items.push(item);
    }

    expect(items).toEqual([{ n: 1 }, { n: 2 }]);
  });
});
