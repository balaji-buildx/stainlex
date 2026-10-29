import { describe, expect, it } from 'vitest';

import { APIUserAbortError } from '../core/error';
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
});
