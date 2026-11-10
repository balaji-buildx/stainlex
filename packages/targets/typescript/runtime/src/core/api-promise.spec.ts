import { describe, expect, it, vi } from 'vitest';

import { BaseStainlexClient } from '../client-base';
import { defaultParseResponse, type APIResponseProps } from '../internal/parse';
import type { FinalRequestOptions } from '../internal/request-options';
import { APIPromise } from './api-promise';
import { AbstractPage, PagePromise, type PageRequestOptions } from './pagination';

const client = new BaseStainlexClient({ apiKey: 'key', baseURL: 'https://api.example.invalid' });
const options: FinalRequestOptions = { method: 'get', path: '/x' };

/** Builds the props of a sent request whose response carries the body and headers given. */
function buildProps(
  body: string | null,
  headers: Record<string, string> = {},
  status = 200,
): APIResponseProps {
  return {
    response: new Response(body, {
      status,
      headers: { 'content-type': 'application/json', ...headers },
    }),
    options,
    controller: new AbortController(),
    requestLogID: 'log_000001',
    retryOfRequestLogID: undefined,
    startTime: 0,
  };
}

/** A one-page page class over a JSON array body, for `PagePromise`. */
class ArrayPage<Item> extends AbstractPage<Item> {
  nextPageRequestOptions(): PageRequestOptions | null {
    return null;
  }

  getPaginatedItems(): Item[] {
    return this.body as Item[];
  }
}

describe('APIPromise', () => {
  it('Promise.all, Promise.race and finally read the parsed body, and parse once', async () => {
    const parse = vi.fn(defaultParseResponse<{ id: string }>);
    const promise = new APIPromise(client, Promise.resolve(buildProps('{"id":"a"}')), parse);
    const onFinally = vi.fn();

    const [all] = await Promise.all([promise]);
    const raced = await Promise.race([promise]);
    await promise.finally(onFinally);

    expect(all).toEqual({ id: 'a' });
    expect(raced).toBe(all);
    expect(onFinally).toHaveBeenCalledTimes(1);
    expect(parse).toHaveBeenCalledTimes(1);
  });

  it('awaiting twice parses once', async () => {
    const parse = vi.fn(defaultParseResponse<{ id: string }>);
    const promise = new APIPromise(client, Promise.resolve(buildProps('{"id":"a"}')), parse);

    const first = await promise;
    const second = await promise;

    expect(first).toEqual({ id: 'a' });
    expect(second).toBe(first);
    expect(parse).toHaveBeenCalledTimes(1);
  });

  it('asResponse leaves the body unread', async () => {
    const parse = vi.fn(defaultParseResponse<{ id: string }>);
    const promise = new APIPromise(client, Promise.resolve(buildProps('{"id":"a"}')), parse);

    const response = await promise.asResponse();

    expect(response.bodyUsed).toBe(false);
    expect(parse).not.toHaveBeenCalled();
  });

  it('withResponse gives request_id from x-request-id', async () => {
    const promise = new APIPromise<{ id: string }>(
      client,
      Promise.resolve(buildProps('{"id":"a"}', { 'x-request-id': 'req_1' })),
    );

    const { data, response, request_id } = await promise.withResponse();

    expect(data).toEqual({ id: 'a' });
    expect(response.status).toBe(200);
    expect(request_id).toBe('req_1');
  });

  it('_thenUnwrap passes props and keeps _request_id', async () => {
    const props = buildProps('{"data":{"id":"a"}}', { 'x-request-id': 'req_2' });
    const seen: APIResponseProps[] = [];
    const promise = new APIPromise<{ data: { id: string } }>(client, Promise.resolve(props));

    const unwrapped = await promise._thenUnwrap((envelope, unwrapProps) => {
      seen.push(unwrapProps);
      return envelope.data;
    });

    expect(unwrapped).toEqual({ id: 'a' });
    expect(seen).toEqual([props]);
    expect(Object.getOwnPropertyDescriptor(unwrapped, '_request_id')).toEqual({
      value: 'req_2',
      writable: false,
      enumerable: false,
      configurable: false,
    });
  });

  it('a PagePromise awaits to a page and iterates', async () => {
    const pagePromise = new PagePromise<ArrayPage<string>, string>(
      client,
      Promise.resolve(buildProps('["a","b"]')),
      ArrayPage,
    );

    const page = await pagePromise;
    const items: string[] = [];
    for await (const item of pagePromise) {
      items.push(item);
    }

    expect(page).toBeInstanceOf(ArrayPage);
    expect(page.getPaginatedItems()).toEqual(['a', 'b']);
    expect(items).toEqual(['a', 'b']);
  });
});

describe('defaultParseResponse', () => {
  it('is undefined for a 204', async () => {
    expect(await defaultParseResponse(client, buildProps(null, {}, 204))).toBeUndefined();
  });

  it('is undefined, unread, for a JSON response whose content-length is 0, whatever its body', async () => {
    const props = buildProps('{"id":"a"}', { 'content-length': '0' });

    expect(await defaultParseResponse(client, props)).toBeUndefined();
    expect(props.response.bodyUsed).toBe(false);
  });

  it('is undefined for a JSON response whose body is empty', async () => {
    expect(await defaultParseResponse(client, buildProps(''))).toBeUndefined();
  });

  it('is the text of a response that is not JSON', async () => {
    expect(await defaultParseResponse(client, buildProps('plain', { 'content-type': 'text/plain' }))).toBe(
      'plain',
    );
  });
});
