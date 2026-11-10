// Unit tests of the client core's retries and timeouts. Every request goes to an injected `fetch` that
// answers in order. A server-directed delay of 0 skips the backoff altogether; any other retry waits
// its jittered backoff, at most 1.5 s in one test. `Math.random` is not stubbed: a constant value
// drives source-map's quick-sort to its worst case, and an error stack mapped through a large SDK's
// source map then overflows the call stack.

// @stainlex-slot testClientImport
import StainlexClient from '../src/client';
// @stainlex-slot-end
import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIUserAbortError,
  BadRequestError,
  InternalServerError,
} from '../src/core/error';
import type { RequestInfo } from '../src/internal/builtin-types';

type Options = NonNullable<ConstructorParameters<typeof StainlexClient>[0]>;

/** What a scripted `fetch` does for one attempt, given the attempt's `fetch` arguments. */
type Step = (init: RequestInit) => Promise<Response>;

/** One scripted client: the client, and the `fetch` arguments of each attempt it sent, in order. */
interface IScriptedClient {
  client: StainlexClient;
  attempts: RequestInit[];
}

/** The options a client needs to be built, with sample values. */
const requiredOptions: Options = {
  // @stainlex-slot testClientOptions
  apiKey: 'My API Key',
  // @stainlex-slot-end
};

/** A server-directed delay of no time, which a retry honours instead of its backoff. */
const noDelay = { 'Retry-After-Ms': '0' };

/** Answers with a JSON body. */
const succeed = (): Step => () =>
  Promise.resolve(
    new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } }),
  );

/** Answers with a failure status and no body, and a server-directed delay of none unless told otherwise. */
const failWith =
  (status: number, headers: Record<string, string> = noDelay): Step =>
  () =>
    Promise.resolve(new Response(null, { status, headers }));

/** Fails to connect. */
const failToConnect = (): Step => () => Promise.reject(new TypeError('fetch failed'));

/** Never answers until the attempt is aborted, which is how a timeout reaches `fetch`. */
const hangUntilAborted = (): Step => (init) =>
  new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  });

/** Builds a client whose `fetch` runs `steps` in order, one per attempt, and fails on an extra attempt. */
const scriptClient = (steps: Step[], options: Options = {}): IScriptedClient => {
  const attempts: RequestInit[] = [];
  const fetch = (_url: RequestInfo, init: RequestInit = {}): Promise<Response> => {
    const step = steps[attempts.length];
    attempts.push(init);
    return step === undefined ? Promise.reject(new Error('an attempt beyond the script')) : step(init);
  };
  const client = new StainlexClient({
    ...requiredOptions,
    baseURL: 'http://localhost:5000/',
    fetch,
    ...options,
  });
  return { client, attempts };
};

/** The value of a header of one attempt, `null` when it was not sent. */
const readHeader = (attempt: RequestInit | undefined, name: string): string | null =>
  new Headers(attempt?.headers).get(name);

/** The `X-Stainless-Retry-Count` of each attempt. */
const readRetryCounts = (attempts: RequestInit[]): Array<string | null> =>
  attempts.map((attempt) => readHeader(attempt, 'x-stainless-retry-count'));

describe('retries', () => {
  test('a 503 then 200 is retried once with X-Stainless-Retry-Count 1', async () => {
    const { client, attempts } = scriptClient([failWith(503, {}), succeed()]);

    expect(await client.get('/foo')).toEqual({ a: 1 });

    expect(readRetryCounts(attempts)).toEqual(['0', '1']);
  });

  test('each retry counts one more', async () => {
    const { client, attempts } = scriptClient([failWith(500), failWith(502), succeed()], { maxRetries: 4 });

    await client.get('/foo');

    expect(readRetryCounts(attempts)).toEqual(['0', '1', '2']);
  });

  test('an NDJSON body is sent raw with its Content-Type, and a retry sends the same bytes (CF-TS indexes.ts:210-223)', async () => {
    const ndjsonText = ['{"id":"a"}', '{"id":"b"}', ''].join('\n');
    const lines = new Blob([ndjsonText], { type: 'application/x-ndjson' });
    const { client, attempts } = scriptClient([failWith(503), succeed()]);

    await client.post('/foo', { body: lines, headers: { 'Content-Type': 'application/x-ndjson' } });

    expect(attempts).toHaveLength(2);
    for (const attempt of attempts) {
      expect(attempt.body).toBe(lines);
      expect(readHeader(attempt, 'content-type')).toBe('application/x-ndjson');
    }
    expect(await new Response(attempts[1]?.body).text()).toBe(ndjsonText);
  });

  test('a connection failure is retried', async () => {
    const { client, attempts } = scriptClient([failToConnect(), succeed()]);

    expect(await client.get('/foo')).toEqual({ a: 1 });

    expect(attempts).toHaveLength(2);
  });

  for (const status of [408, 409, 429, 500, 503]) {
    test(`a ${status} is retried`, async () => {
      const { client, attempts } = scriptClient([failWith(status), succeed()]);

      await client.get('/foo');

      expect(attempts).toHaveLength(2);
    });
  }

  test('a 400 is not retried', async () => {
    const { client, attempts } = scriptClient([failWith(400), succeed()]);

    await expect(client.get('/foo')).rejects.toThrow(BadRequestError);

    expect(attempts).toHaveLength(1);
  });

  test('the error of the last attempt is thrown after the retries run out', async () => {
    const { client, attempts } = scriptClient([failWith(503), failWith(503), failWith(503)], {
      maxRetries: 2,
    });

    await expect(client.get('/foo')).rejects.toThrow(InternalServerError);

    expect(attempts).toHaveLength(3);
  });

  test('a connection failure is thrown as APIConnectionError after the retries run out', async () => {
    const { client, attempts } = scriptClient([failToConnect(), failToConnect()], { maxRetries: 1 });

    await expect(client.get('/foo')).rejects.toThrow(APIConnectionError);

    expect(attempts).toHaveLength(2);
  });

  test('maxRetries 0 sends one attempt', async () => {
    const { client, attempts } = scriptClient([failWith(503), succeed()], { maxRetries: 0 });

    await expect(client.get('/foo')).rejects.toThrow(InternalServerError);

    expect(attempts).toHaveLength(1);
  });

  test("a call's maxRetries overrides the client's", async () => {
    const { client, attempts } = scriptClient([failWith(503), succeed()], { maxRetries: 0 });

    expect(await client.get('/foo', { maxRetries: 1 })).toEqual({ a: 1 });

    expect(attempts).toHaveLength(2);
  });

  test('x-should-retry false stops a retry of a 503', async () => {
    const { client, attempts } = scriptClient([failWith(503, { 'x-should-retry': 'false' }), succeed()]);

    await expect(client.get('/foo')).rejects.toThrow(InternalServerError);

    expect(attempts).toHaveLength(1);
  });

  test('x-should-retry true retries a 400', async () => {
    const { client, attempts } = scriptClient([
      failWith(400, { 'x-should-retry': 'true', ...noDelay }),
      succeed(),
    ]);

    expect(await client.get('/foo')).toEqual({ a: 1 });

    expect(attempts).toHaveLength(2);
  });

  test('a 429 with retry-after is retried', async () => {
    const { client, attempts } = scriptClient([failWith(429, { 'Retry-After': '0' }), succeed()]);

    expect(await client.get('/foo')).toEqual({ a: 1 });

    expect(attempts).toHaveLength(2);
  });

  test('X-Stainless-Retry-Count is left out when the call sets it to null', async () => {
    const { client, attempts } = scriptClient([failWith(429), succeed()]);

    await client.get('/foo', { headers: { 'X-Stainless-Retry-Count': null } });

    expect(readRetryCounts(attempts)).toEqual([null, null]);
  });

  test('X-Stainless-Retry-Count is left out when the client defaults it to null', async () => {
    const { client, attempts } = scriptClient([failWith(429), succeed()], {
      defaultHeaders: { 'X-Stainless-Retry-Count': null },
    });

    await client.get('/foo');

    expect(readRetryCounts(attempts)).toEqual([null, null]);
  });

  test("X-Stainless-Retry-Count is the call's own value when the call sets one", async () => {
    const { client, attempts } = scriptClient([failWith(429), succeed()]);

    await client.get('/foo', { headers: { 'X-Stainless-Retry-Count': '42' } });

    expect(readRetryCounts(attempts)).toEqual(['42', '42']);
  });
});

describe('timeouts', () => {
  test('a timeout raises APIConnectionTimeoutError', async () => {
    const { client, attempts } = scriptClient([hangUntilAborted()], { timeout: 10, maxRetries: 0 });

    await expect(client.get('/foo')).rejects.toThrow(APIConnectionTimeoutError);

    expect(attempts).toHaveLength(1);
  });

  test('an APIConnectionTimeoutError is an APIConnectionError', async () => {
    const { client } = scriptClient([hangUntilAborted()], { timeout: 10, maxRetries: 0 });

    await expect(client.get('/foo')).rejects.toThrow(APIConnectionError);
  });

  test("a call's timeout overrides the client's", async () => {
    const { client } = scriptClient([hangUntilAborted()], { maxRetries: 0 });

    await expect(client.get('/foo', { timeout: 10 })).rejects.toThrow(APIConnectionTimeoutError);
  });

  test('a timed-out attempt is retried', async () => {
    const { client, attempts } = scriptClient([hangUntilAborted(), succeed()], {
      timeout: 10,
      maxRetries: 1,
    });

    expect(await client.get('/foo')).toEqual({ a: 1 });

    expect(attempts).toHaveLength(2);
  });

  test('a timeout is thrown after the retries run out', async () => {
    const { client, attempts } = scriptClient([hangUntilAborted(), hangUntilAborted()], {
      timeout: 10,
      maxRetries: 1,
    });

    await expect(client.get('/foo')).rejects.toThrow(APIConnectionTimeoutError);

    expect(attempts).toHaveLength(2);
  });

  test("the caller's abort raises APIUserAbortError and is not retried", async () => {
    const controller = new AbortController();
    const { client, attempts } = scriptClient([hangUntilAborted(), succeed()]);

    const call = client.get('/foo', { signal: controller.signal });
    controller.abort();

    await expect(call).rejects.toThrow(APIUserAbortError);
    expect(attempts.length).toBeLessThanOrEqual(1);
  });

  test('a call with a timeout sends it as X-Stainless-Timeout, in seconds', async () => {
    const { client, attempts } = scriptClient([succeed()]);

    await client.get('/foo', { timeout: 5000 });

    expect(readHeader(attempts[0], 'x-stainless-timeout')).toBe('5');
  });
});
