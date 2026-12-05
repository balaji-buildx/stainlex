import { describe, expect, it, vi } from 'vitest';

import { BaseStainlexClient } from '../client-base';
import { Stream } from '../core/streaming';
import { JSONLDecoder } from './decoders/jsonl';
import { defaultParseResponse, type APIResponseProps } from './parse';
import type { FinalRequestOptions } from './request-options';

const client = new BaseStainlexClient({ apiKey: 'key', baseURL: 'https://api.example.invalid' });

/** Builds the props of a sent request with the options and body given. */
function buildProps(options: FinalRequestOptions, body: string): APIResponseProps {
  return {
    response: new Response(body),
    options,
    controller: new AbortController(),
    requestLogID: 'log_000001',
    retryOfRequestLogID: undefined,
    startTime: 0,
  };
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

describe('defaultParseResponse with __binaryResponse (AN-M2b 7)', () => {
  it('__binaryResponse returns the Response with bodyUsed false', async () => {
    const props = buildProps({ method: 'get', path: '/x', __binaryResponse: true }, '%PDF');

    const parsed = await defaultParseResponse<Response>(client, props);

    expect(parsed).toBe(props.response);
    expect(parsed.bodyUsed).toBe(false);
  });

  it('__binaryResponse wins over a JSON content type: the body is not parsed', async () => {
    const props: APIResponseProps = {
      response: new Response('{"a":1}', { headers: { 'content-type': 'application/json' } }),
      options: { method: 'get', path: '/x', __binaryResponse: true },
      controller: new AbortController(),
      requestLogID: 'log_000001',
      retryOfRequestLogID: undefined,
      startTime: 0,
    };

    const parsed = await defaultParseResponse<Response>(client, props);

    expect(parsed).toBe(props.response);
    expect(parsed.bodyUsed).toBe(false);
  });

  it('a 204 with __binaryResponse gives nothing, as without it', async () => {
    const props: APIResponseProps = {
      response: new Response(null, { status: 204 }),
      options: { method: 'get', path: '/x', __binaryResponse: true },
      controller: new AbortController(),
      requestLogID: 'log_000001',
      retryOfRequestLogID: undefined,
      startTime: 0,
    };

    expect(await defaultParseResponse<Response>(client, props)).toBeUndefined();
  });

  it('a text/plain body parses to a string', async () => {
    const props: APIResponseProps = {
      response: new Response('plain words', { headers: { 'content-type': 'text/plain' } }),
      options: { method: 'get', path: '/x' },
      controller: new AbortController(),
      requestLogID: 'log_000001',
      retryOfRequestLogID: undefined,
      startTime: 0,
    };

    expect(await defaultParseResponse<string>(client, props)).toBe('plain words');
  });
});

describe('defaultParseResponse logging', () => {
  it('hypeman-ts-22f83f9d H1: writes a debug line once the body is parsed, when the log level is debug', async () => {
    const lines: string[] = [];
    const details: unknown[] = [];
    const record = (message: string, ...rest: unknown[]): void => {
      lines.push(message);
      details.push(...rest);
    };
    const logger = { error: record, warn: record, info: record, debug: record };
    const debugClient = new BaseStainlexClient({ apiKey: 'key', logger, logLevel: 'debug' });
    const quietClient = new BaseStainlexClient({ apiKey: 'key', logger, logLevel: 'info' });
    const retriedProps: APIResponseProps = {
      ...buildProps({ method: 'get', path: '/items?token=secret-token' }, '{"secret":"body-value"}'),
      retryOfRequestLogID: 'log_000000',
    };

    await defaultParseResponse(debugClient, retriedProps);
    await defaultParseResponse(quietClient, buildProps({ method: 'get', path: '/' }, ''));

    expect(lines).toEqual(['[log_000001] response parsed']);
    // The record carries the status, the duration and the retried attempt only: no body, no URL.
    expect(details).toHaveLength(1);
    expect(details[0]).toMatchObject({ status: 200, retryOf: 'log_000000' });
    expect(Object.keys(details[0] as object).sort()).toEqual(['durationMs', 'retryOf', 'status']);
    expect(JSON.stringify(details)).not.toMatch(/secret|items|url|body/i);
  });
});
