import { describe, expect, it } from 'vitest';

import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIUserAbortError,
  BadRequestError,
} from '../core/error';
import { calculateRetryDelayMs, fetchWithRetries, type RetryOptions } from './retry';

type FakeServer = { fetch: RetryOptions['fetch']; calls: () => number };

/**
 * A fetch that answers with one queued status per attempt and records how often it was called.
 */
function queueResponses(...statuses: number[]): FakeServer {
  let calls = 0;
  return {
    fetch: (): Promise<Response> => {
      const status = statuses[calls] ?? 200;
      calls += 1;
      return Promise.resolve(new Response(status === 200 ? '{}' : null, { status }));
    },
    calls: (): number => calls,
  };
}

/**
 * Retry options with no real waiting: `sleep` records each delay, and `U` is pinned to 0.
 */
function buildOptions(fetch: RetryOptions['fetch'], delays: number[]): RetryOptions {
  return {
    fetch,
    maxRetries: 2,
    initialRetryDelayMs: 500,
    maxRetryDelayMs: 8000,
    timeout: 60000,
    random: () => 0,
    sleep: (ms: number): Promise<void> => {
      delays.push(ms);
      return Promise.resolve();
    },
  };
}

describe('fetchWithRetries', () => {
  it('delays are 0.5 s and 1.0 s at U=0 for 503, 503, 200', async () => {
    const server = queueResponses(503, 503, 200);
    const delays: number[] = [];

    const response = await fetchWithRetries(
      'https://api.acme.example/x',
      {},
      buildOptions(server.fetch, delays),
    );

    expect(response.status).toBe(200);
    expect(server.calls()).toBe(3);
    expect(delays).toEqual([500, 1000]);
  });

  it('400 is not retried', async () => {
    const server = queueResponses(400);
    const delays: number[] = [];

    await expect(
      fetchWithRetries('https://api.acme.example/x', {}, buildOptions(server.fetch, delays)),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(server.calls()).toBe(1);
    expect(delays).toEqual([]);
  });

  it.each([408, 409, 429, 500])('%i is retried', async (status) => {
    const server = queueResponses(status, 200);

    await fetchWithRetries('https://api.acme.example/x', {}, buildOptions(server.fetch, []));

    expect(server.calls()).toBe(2);
  });

  it('x-should-retry overrides the status rule in both directions', async () => {
    let calls = 0;
    const answers = [
      new Response(null, { status: 400, headers: { 'x-should-retry': 'true' } }),
      new Response(null, { status: 500, headers: { 'x-should-retry': 'false' } }),
    ];
    const fetch: RetryOptions['fetch'] = () => {
      const answer = answers[calls];
      calls += 1;
      return answer === undefined ? Promise.reject(new Error('no more answers')) : Promise.resolve(answer);
    };

    await expect(fetchWithRetries('https://api.acme.example/x', {}, buildOptions(fetch, []))).rejects.toThrow(
      '500 status code (no body)',
    );
    expect(calls).toBe(2);
  });

  it('raises the connection error after the retries are exhausted', async () => {
    let calls = 0;
    const fetch: RetryOptions['fetch'] = () => {
      calls += 1;
      return Promise.reject(new TypeError('fetch failed'));
    };

    await expect(
      fetchWithRetries('https://api.acme.example/x', {}, buildOptions(fetch, [])),
    ).rejects.toBeInstanceOf(APIConnectionError);
    expect(calls).toBe(3);
  });

  it('gives a status error the "<status> <message>" message from the body', async () => {
    const fetch: RetryOptions['fetch'] = () =>
      Promise.resolve(
        new Response('{"message":"no such card"}', {
          status: 404,
          headers: { 'content-type': 'application/json' },
        }),
      );

    await expect(fetchWithRetries('https://api.acme.example/x', {}, buildOptions(fetch, []))).rejects.toThrow(
      '404 no such card',
    );
  });
});

/**
 * A fetch that never answers on its own: it rejects only when its attempt's signal aborts, as a real
 * fetch does. It counts how often it was called.
 */
function hangUntilAborted(): FakeServer {
  let calls = 0;
  return {
    fetch: (_url: string, init?: RequestInit): Promise<Response> => {
      calls += 1;
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('This operation was aborted', 'AbortError'));
        });
      });
    },
    calls: (): number => calls,
  };
}

describe('fetchWithRetries cancellation', () => {
  it('raises APIUserAbortError when the caller aborts, and does not retry', async () => {
    const server = hangUntilAborted();
    const caller = new AbortController();
    const delays: number[] = [];

    const call = fetchWithRetries(
      'https://api.acme.example/x',
      {},
      {
        ...buildOptions(server.fetch, delays),
        signal: caller.signal,
      },
    );
    caller.abort();

    await expect(call).rejects.toBeInstanceOf(APIUserAbortError);
    expect(server.calls()).toBe(1);
    expect(delays).toEqual([]);
  });

  it('raises APIConnectionTimeoutError once every timed-out attempt is spent', async () => {
    const server = hangUntilAborted();
    const delays: number[] = [];

    const call = fetchWithRetries(
      'https://api.acme.example/x',
      {},
      {
        ...buildOptions(server.fetch, delays),
        timeout: 5,
      },
    );

    await expect(call).rejects.toBeInstanceOf(APIConnectionTimeoutError);
    expect(server.calls()).toBe(3);
    expect(delays).toEqual([500, 1000]);
  });
});

describe('calculateRetryDelayMs', () => {
  const policy = { maxRetries: 2, initialRetryDelayMs: 500, maxRetryDelayMs: 8000 };

  it('caps the backoff at the maximum delay and applies up to 25 % subtractive jitter', () => {
    expect(calculateRetryDelayMs(5, policy, () => 0, new Headers())).toBe(8000);
    expect(calculateRetryDelayMs(0, policy, () => 0.5, new Headers())).toBe(437.5);
  });

  it('honours retry-after-ms, then retry-after seconds, within 0 to 60 s', () => {
    expect(calculateRetryDelayMs(0, policy, () => 0, new Headers({ 'retry-after-ms': '1500' }))).toBe(1500);
    expect(calculateRetryDelayMs(0, policy, () => 0, new Headers({ 'retry-after': '2' }))).toBe(2000);
    expect(calculateRetryDelayMs(0, policy, () => 0, new Headers({ 'retry-after': '120' }))).toBe(500);
  });
});
