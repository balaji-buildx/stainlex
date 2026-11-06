import { describe, expect, it } from 'vitest';

import { APIUserAbortError } from '../core/error';
import { buildHeaders } from './headers';
import { makeRequest } from './request-options';
import type { Fetch } from './retry';

const defaults = {
  baseURL: 'https://api.acme.example',
  headers: { Authorization: 'Bearer key' },
  maxRetries: 2,
  initialRetryDelayMs: 500,
  maxRetryDelayMs: 8000,
  timeout: 60000,
};

/**
 * A fetch whose response headers arrive at once but whose JSON body never finishes: the body stream
 * errors only when the attempt's signal aborts, as a real streamed body does.
 */
const respondWithEndlessBody: Fetch = (_url, init) =>
  Promise.resolve(
    new Response(
      new ReadableStream<Uint8Array>({
        start(controller): void {
          controller.enqueue(new TextEncoder().encode('{"id":'));
          init?.signal?.addEventListener('abort', () => {
            controller.error(new DOMException('This operation was aborted', 'AbortError'));
          });
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ),
  );

describe('makeRequest', () => {
  it('raises APIUserAbortError when the caller aborts while the body is being read', async () => {
    const caller = new AbortController();

    const call = makeRequest(
      { method: 'get', path: '/accounts/acc_1', signal: caller.signal },
      { ...defaults, fetch: respondWithEndlessBody },
    );
    setTimeout(() => {
      caller.abort();
    }, 5);

    await expect(call).rejects.toBeInstanceOf(APIUserAbortError);
  });

  it('sends the client headers and a JSON body, and resolves to the parsed response', async () => {
    let sent: Request | undefined;
    const fetch: Fetch = (url, init) => {
      sent = new Request(url, init);
      return Promise.resolve(Response.json({ id: 'acc_1' }));
    };

    const account = await makeRequest(
      { method: 'post', path: '/accounts', body: { name: 'Jane' }, query: { tags: ['a', 'b'] } },
      { ...defaults, fetch },
    );

    expect(account).toEqual({ id: 'acc_1' });
    expect(sent?.method).toBe('POST');
    expect(sent?.url).toBe('https://api.acme.example/accounts?tags=a%2Cb');
    expect(sent?.headers.get('authorization')).toBe('Bearer key');
    expect(await sent?.text()).toBe('{"name":"Jane"}');
  });

  it('resolves to undefined, unread, for a JSON response whose content-length is 0, whatever its body', async () => {
    const fetch: Fetch = () =>
      Promise.resolve(
        new Response('{"id":"acc_1"}', {
          status: 200,
          headers: { 'content-type': 'application/json', 'content-length': '0' },
        }),
      );

    const result = await makeRequest({ method: 'delete', path: '/inputs/i_1' }, { ...defaults, fetch });

    expect(result).toBeUndefined();
  });

  it('resolves to undefined for a JSON response whose body is empty, with no content-length', async () => {
    const fetch: Fetch = () =>
      Promise.resolve(
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller): void {
              controller.close();
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );

    const result = await makeRequest({ method: 'delete', path: '/inputs/i_1' }, { ...defaults, fetch });

    expect(result).toBeUndefined();
  });
});

describe('query encoding of nested objects', () => {
  /** Sends a GET with the query and returns the URL the client requested. */
  async function requestWith(query: object): Promise<URL> {
    let requested = '';
    const fetch: Fetch = (url) => {
      requested = String(url);
      return Promise.resolve(Response.json({}));
    };
    await makeRequest({ method: 'get', path: '/items', query }, { ...defaults, fetch });
    return new URL(requested);
  }

  it('encodes {a: {b: 1}} as a[b]=1', async () => {
    const url = await requestWith({ a: { b: 1 } });

    expect([...url.searchParams.entries()]).toEqual([['a[b]', '1']]);
  });

  it('writes a nested object depth first in key order, with arrays comma separated', async () => {
    const url = await requestWith({
      filter: { status: 'open', range: { from: 1, to: 2 }, tags: ['x', 'y'] },
      page: 3,
    });

    expect([...url.searchParams.entries()]).toEqual([
      ['filter[status]', 'open'],
      ['filter[range][from]', '1'],
      ['filter[range][to]', '2'],
      ['filter[tags]', 'x,y'],
      ['page', '3'],
    ]);
  });

  it('leaves out an undefined member of a nested object and sends null empty', async () => {
    const url = await requestWith({ a: { b: undefined, c: null } });

    expect([...url.searchParams.entries()]).toEqual([['a[c]', '']]);
  });

  it('still refuses an object inside an array, which has no default encoding', async () => {
    await expect(requestWith({ a: [{ b: 1 }] })).rejects.toThrow(
      'Cannot encode the query parameter a: an object inside an array is not supported.',
    );
  });

  it('removes a client default header that the per-request buildHeaders nulls', async () => {
    let sent: Request | undefined;
    const fetch: Fetch = (url, init) => {
      sent = new Request(url, init);
      return Promise.resolve(Response.json({}));
    };

    await makeRequest(
      { method: 'get', path: '/accounts', headers: buildHeaders([{ 'X-D': null }]) },
      { ...defaults, headers: { 'X-D': 'default', Authorization: 'Bearer key' }, fetch },
    );

    expect(sent?.headers.has('x-d')).toBe(false);
    expect(sent?.headers.get('authorization')).toBe('Bearer key');
  });
});
