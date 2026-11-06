import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BaseStainlexClient, type ClientOptions, type Fetch } from './client-base';
import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIUserAbortError,
  BadRequestError,
  InternalServerError,
} from './core/error';
import { buildHeaders } from './internal/headers';

/** A client built from the template's stand-ins: one option, one environment. */
class StandInClient extends BaseStainlexClient {}

/** What a scripted fetch answers one attempt with: a status and headers, or a thrown error. */
type ScriptedAnswer = { status: number; headers?: Record<string, string>; body?: string } | Error;

/** A fetch that answers each attempt from a script and records when, and with what, it was called. */
type ScriptedServer = {
  fetch: Fetch;
  /** The fake-clock time of each attempt. */
  times: number[];
  /** Each attempt's request. */
  requests: Request[];
};

/** Builds a fetch that answers attempt n with `answers[n]`, then 200 `{}` once the script runs out. */
function scriptServer(...answers: ScriptedAnswer[]): ScriptedServer {
  const server: ScriptedServer = {
    times: [],
    requests: [],
    fetch: (url, init) => {
      const answer = answers[server.times.length] ?? { status: 200 };
      server.times.push(Date.now());
      server.requests.push(new Request(url, init));
      if (answer instanceof Error) {
        return Promise.reject(answer);
      }
      const body = answer.body ?? (answer.status === 200 ? '{}' : null);
      return Promise.resolve(
        new Response(body, {
          status: answer.status,
          headers: { 'content-type': 'application/json', ...answer.headers },
        }),
      );
    },
  };
  return server;
}

/** Builds a fetch that never answers: it rejects only when its attempt's signal aborts. */
function hangServer(): ScriptedServer {
  const server: ScriptedServer = {
    times: [],
    requests: [],
    fetch: (url, init) => {
      server.times.push(Date.now());
      server.requests.push(new Request(url, init));
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('This operation was aborted', 'AbortError'));
        });
      });
    },
  };
  return server;
}

/** Builds a client on the stand-in base URL with the fetch given. */
function buildClient(fetch: Fetch, options: ClientOptions = {}): StandInClient {
  return new StandInClient({ apiKey: 'key', baseURL: 'https://api.example.invalid', fetch, ...options });
}

/** The gaps between consecutive attempts, in fake-clock milliseconds. */
function gapsOf(times: readonly number[]): number[] {
  return times.slice(1).map((time, index) => time - (times[index] ?? time));
}

/** Runs a call to completion on the fake clock and returns its settled outcome. */
async function settle<T>(call: Promise<T>): Promise<PromiseSettledResult<T>> {
  const outcome = Promise.allSettled([call]);
  await vi.runAllTimersAsync();
  const [settled] = await outcome;
  return settled;
}

/** The reason a settled call was rejected with, failing the test when it was fulfilled. */
function requireRejection<T>(outcome: PromiseSettledResult<T>): unknown {
  if (outcome.status === 'fulfilled') {
    throw new Error('the call was fulfilled');
  }
  return outcome.reason;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  vi.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('BaseStainlexClient retries', () => {
  it('503, 503, 200 waits 500 then 1000 ms at random 0', async () => {
    const server = scriptServer({ status: 503 }, { status: 503 });

    const outcome = await settle(buildClient(server.fetch).get('/x'));

    expect(outcome).toEqual({ status: 'fulfilled', value: {} });
    expect(gapsOf(server.times)).toEqual([500, 1000]);
  });

  it('delays fall in [375, 500] and [750, 1000] at random 0.999', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const server = scriptServer({ status: 503 }, { status: 503 });

    await settle(buildClient(server.fetch).get('/x'));

    const [first = 0, second = 0] = gapsOf(server.times);
    expect(first).toBeGreaterThanOrEqual(375);
    expect(first).toBeLessThan(500);
    expect(second).toBeGreaterThanOrEqual(750);
    expect(second).toBeLessThan(1000);
  });

  it('400 makes one attempt', async () => {
    const server = scriptServer({ status: 400 });

    const outcome = await settle(buildClient(server.fetch).get('/x'));

    expect(requireRejection(outcome)).toBeInstanceOf(BadRequestError);
    expect(server.times).toHaveLength(1);
  });

  it.each([408, 409, 429, 500])('%i is retried', async (status) => {
    const server = scriptServer({ status });

    await settle(buildClient(server.fetch).get('/x'));

    expect(server.times).toHaveLength(2);
  });

  it('x-should-retry true retries a 400, and false stops a 500', async () => {
    const server = scriptServer(
      { status: 400, headers: { 'x-should-retry': 'true' } },
      { status: 500, headers: { 'x-should-retry': 'false' } },
    );

    const outcome = await settle(buildClient(server.fetch).get('/x'));

    expect(requireRejection(outcome)).toBeInstanceOf(InternalServerError);
    expect(server.times).toHaveLength(2);
  });

  it('retry-after-ms 1500 waits 1500', async () => {
    const server = scriptServer({ status: 503, headers: { 'retry-after-ms': '1500' } });

    await settle(buildClient(server.fetch).get('/x'));

    expect(gapsOf(server.times)).toEqual([1500]);
  });

  it('maxRetries 6 waits 500, 1000, 2000, 4000, 8000, then 8000 ms at random 0: the backoff stops at its ceiling', async () => {
    const server = scriptServer(...Array.from({ length: 7 }, () => ({ status: 503 })));

    await settle(buildClient(server.fetch, { maxRetries: 6 }).get('/x'));

    expect(gapsOf(server.times)).toEqual([500, 1000, 2000, 4000, 8000, 8000]);
  });

  it('retry-after 2 waits 2000', async () => {
    const server = scriptServer({ status: 503, headers: { 'retry-after': '2' } });

    await settle(buildClient(server.fetch).get('/x'));

    expect(gapsOf(server.times)).toEqual([2000]);
  });

  it('retry-after 120 uses backoff', async () => {
    const server = scriptServer({ status: 503, headers: { 'retry-after': '120' } });

    await settle(buildClient(server.fetch).get('/x'));

    expect(gapsOf(server.times)).toEqual([500]);
  });

  it('retry-after-ms 0 retries at once', async () => {
    const server = scriptServer({ status: 503, headers: { 'retry-after-ms': '0' } });

    await settle(buildClient(server.fetch).get('/x'));

    expect(gapsOf(server.times)).toEqual([0]);
  });

  it('an HTTP-date retry-after is honoured', async () => {
    const retryAt = new Date(Date.now() + 3000).toUTCString();
    const server = scriptServer({ status: 503, headers: { 'retry-after': retryAt } });

    await settle(buildClient(server.fetch).get('/x'));

    expect(gapsOf(server.times)).toEqual([3000]);
  });

  it('a hung server raises APIConnectionTimeoutError after maxRetries + 1 attempts', async () => {
    const server = hangServer();

    const outcome = await settle(buildClient(server.fetch, { timeout: 5 }).get('/x'));

    expect(requireRejection(outcome)).toBeInstanceOf(APIConnectionTimeoutError);
    expect(server.times).toHaveLength(3);
    expect(gapsOf(server.times)).toEqual([505, 1005]);
  });

  it('an abort is APIUserAbortError and not retried', async () => {
    const server = hangServer();
    const caller = new AbortController();

    const call = buildClient(server.fetch).get('/x', { signal: caller.signal });
    setTimeout(() => {
      caller.abort();
    }, 10);
    const outcome = await settle(call);

    expect(requireRejection(outcome)).toBeInstanceOf(APIUserAbortError);
    expect(server.times).toHaveLength(1);
  });

  it("lets go of the caller's signal after each failed attempt, so retries leave no listener behind", async () => {
    const failure = new TypeError('fetch failed');
    const server = scriptServer(failure, failure, failure);
    const caller = new AbortController();
    const added = vi.spyOn(caller.signal, 'addEventListener');
    const removed = vi.spyOn(caller.signal, 'removeEventListener');

    await settle(buildClient(server.fetch).get('/x', { signal: caller.signal }));

    expect(added).toHaveBeenCalledTimes(3);
    expect(removed.mock.calls.map(([type, listener]) => [type, listener])).toEqual(
      added.mock.calls.map(([type, listener]) => [type, listener]),
    );
  });

  it('a fetch TypeError is APIConnectionError with its cause', async () => {
    const failure = new TypeError('fetch failed');
    const server = scriptServer(failure, failure, failure);

    const outcome = await settle(buildClient(server.fetch).get('/x'));

    const reason = requireRejection(outcome);
    expect(reason).toBeInstanceOf(APIConnectionError);
    expect(reason).not.toBeInstanceOf(APIConnectionTimeoutError);
    expect(reason).toHaveProperty('cause', failure);
    expect(server.times).toHaveLength(3);
  });

  it('per-request maxRetries and timeout win', async () => {
    const server = hangServer();

    const outcome = await settle(
      buildClient(server.fetch, { maxRetries: 5, timeout: 60000 }).get('/x', { maxRetries: 1, timeout: 20 }),
    );

    expect(requireRejection(outcome)).toBeInstanceOf(APIConnectionTimeoutError);
    expect(gapsOf(server.times)).toEqual([520]);
  });

  it('gives a status error the "<status> <message>" message from its JSON body', async () => {
    const server = scriptServer({ status: 404, body: '{"message":"no such card"}' });

    const outcome = await settle(buildClient(server.fetch).get('/x'));

    expect(requireRejection(outcome)).toHaveProperty('message', '404 no such card');
  });
});

describe('BaseStainlexClient requests', () => {
  it('sends Accept, then auth, then the JSON body, and resolves to the parsed response', async () => {
    const server = scriptServer({ status: 200, body: '{"id":"acc_1"}' });

    const outcome = await settle(
      buildClient(server.fetch).post('/accounts', { body: { name: 'Jane' }, query: { tags: ['a', 'b'] } }),
    );

    expect(outcome).toEqual({ status: 'fulfilled', value: { id: 'acc_1' } });
    const [sent] = server.requests;
    expect(sent?.method).toBe('POST');
    expect(sent?.url).toBe('https://api.example.invalid/accounts?tags=a%2Cb');
    expect(sent?.headers.get('accept')).toBe('application/json');
    expect(sent?.headers.get('authorization')).toBe('Bearer key');
    expect(sent?.headers.get('content-type')).toBe('application/json');
    expect(await sent?.text()).toBe('{"name":"Jane"}');
  });

  it('lets a per-request header replace Accept, and a per-request null remove the auth header', async () => {
    const server = scriptServer();

    await settle(
      buildClient(server.fetch).get('/x', {
        headers: buildHeaders([{ Accept: 'text/plain', Authorization: null }]),
      }),
    );

    const [sent] = server.requests;
    expect(sent?.headers.get('accept')).toBe('text/plain');
    expect(sent?.headers.has('authorization')).toBe(false);
  });

  it('passes a URLSearchParams body through unchanged', async () => {
    const server = scriptServer();

    await settle(buildClient(server.fetch).post('/x', { body: new URLSearchParams({ a: '1' }) }));

    const [sent] = server.requests;
    expect(await sent?.text()).toBe('a=1');
    expect(sent?.headers.get('content-type')).toBe('application/x-www-form-urlencoded;charset=UTF-8');
  });

  it('keeps the query a path already carries, under the call query', async () => {
    const server = scriptServer();

    await settle(buildClient(server.fetch).get('/items?cursor=c1&limit=5', { query: { limit: 10 } }));

    expect(server.requests[0]?.url).toBe('https://api.example.invalid/items?cursor=c1&limit=10');
  });

  it('raises APIUserAbortError when the caller aborts while the body is read', async () => {
    const caller = new AbortController();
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

    const call = buildClient(respondWithEndlessBody).get('/x', { signal: caller.signal });
    setTimeout(() => {
      caller.abort();
    }, 5);
    const outcome = await settle(call);

    expect(requireRejection(outcome)).toBeInstanceOf(APIUserAbortError);
  });
});

/** An async iterable of the chunks given, readable once, like a Node read stream. */
function oneShotBytes(...chunks: string[]): AsyncIterable<Uint8Array> {
  let isRead = false;
  return {
    async *[Symbol.asyncIterator](): AsyncGenerator<Uint8Array> {
      if (isRead) {
        return;
      }
      isRead = true;
      for (const chunk of chunks) {
        await Promise.resolve();
        yield new TextEncoder().encode(chunk);
      }
    },
  };
}

describe('BaseStainlexClient raw bodies (F15, AN-M2b 8)', () => {
  it.each([
    ['a FormData', (): RequestInit['body'] => new FormData(), 'multipart/form-data'],
    ['a Blob', (): RequestInit['body'] => new Blob(['raw']), null],
    ['an ArrayBuffer', (): RequestInit['body'] => new TextEncoder().encode('raw').buffer, null],
    ['a typed array', (): RequestInit['body'] => new TextEncoder().encode('raw'), null],
  ])('sends %s body as it is, with no JSON Content-Type', async (_kind, makeBody, contentTypePrefix) => {
    const server = scriptServer();

    await settle(buildClient(server.fetch).post('/x', { body: makeBody() }));

    const contentType = server.requests[0]?.headers.get('content-type') ?? null;
    expect(contentType === null ? null : contentType.split(';')[0]).toBe(contentTypePrefix);
  });

  it('sends a ReadableStream body as it is, half duplex', async () => {
    const server = scriptServer();
    const body = new ReadableStream<Uint8Array>({
      start(controller): void {
        controller.enqueue(new TextEncoder().encode('streamed'));
        controller.close();
      },
    });

    const outcome = await settle(buildClient(server.fetch).post('/x', { body }));

    expect(outcome.status).toBe('fulfilled');
    expect(await server.requests[0]?.text()).toBe('streamed');
  });

  it('sends a string body as it is when the call sets a Content-Type, else as JSON', async () => {
    const server = scriptServer();
    const textClient = buildClient(server.fetch);

    await settle(textClient.post('/x', { body: 'a,b', headers: { 'Content-Type': 'text/csv' } }));
    await settle(textClient.post('/x', { body: 'a,b' }));

    const [text, json] = server.requests;
    expect([text?.headers.get('content-type'), await text?.text()]).toEqual(['text/csv', 'a,b']);
    expect([json?.headers.get('content-type'), await json?.text()]).toEqual(['application/json', '"a,b"']);
  });

  it('an async-iterable binary body retried after 503 sends equal bytes twice, with its Content-Type (MB-3)', async () => {
    const server = scriptServer({ status: 503 });

    const outcome = await settle(
      buildClient(server.fetch).post('/upload', {
        body: oneShotBytes('one ', 'shot'),
        headers: { 'Content-Type': 'application/octet-stream' },
      }),
    );

    expect(outcome.status).toBe('fulfilled');
    expect(server.requests).toHaveLength(2);
    const sent = await Promise.all(server.requests.map((request) => request.text()));
    expect(sent).toEqual(['one shot', 'one shot']);
    expect(server.requests.map((request) => request.headers.get('content-type'))).toEqual([
      'application/octet-stream',
      'application/octet-stream',
    ]);
  });

  it("the method's Content-Type wins over the type a buffered body carries (MB-3)", async () => {
    const server = scriptServer();
    const body = new Response('%PDF', { headers: { 'content-type': 'text/plain' } });

    await settle(
      buildClient(server.fetch).post('/upload', { body, headers: { 'Content-Type': 'application/pdf' } }),
    );

    expect(server.requests[0]?.headers.get('content-type')).toBe('application/pdf');
  });

  it('a call with __binaryResponse resolves to the unread Response through APIPromise', async () => {
    const server = scriptServer({
      status: 200,
      body: '%PDF',
      headers: { 'content-type': 'application/pdf' },
    });

    const outcome = await settle(
      buildClient(server.fetch).get<Response>('/download', { __binaryResponse: true }),
    );

    if (outcome.status === 'rejected') {
      throw new Error('the call was rejected');
    }
    expect(outcome.value).toBeInstanceOf(Response);
    expect(outcome.value.bodyUsed).toBe(false);
    expect(await outcome.value.text()).toBe('%PDF');
  });

  it('a Response binary body is buffered once and replayed', async () => {
    const server = scriptServer({ status: 503 });

    await settle(buildClient(server.fetch).post('/upload', { body: new Response('bytes') }));

    const sent = await Promise.all(server.requests.map((request) => request.text()));
    expect(sent).toEqual(['bytes', 'bytes']);
  });
});
