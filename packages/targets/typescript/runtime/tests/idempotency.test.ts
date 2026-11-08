// Unit tests of the idempotency key, for an SDK whose config names an idempotency header. A call that is
// not a GET sends a key in that header, the same one on every attempt of the call. Every request goes
// to an injected `fetch`, so nothing here needs a mock server or the network.

// @stainlex-slot testClientImport
import StainlexClient from '../src/client';
// @stainlex-slot-end
import type { RequestInfo } from '../src/internal/builtin-types';

type Options = NonNullable<ConstructorParameters<typeof StainlexClient>[0]>;

/** The options a client needs to be built, with sample values. */
const requiredOptions: Options = {
  // @stainlex-slot testClientOptions
  apiKey: 'My API Key',
  // @stainlex-slot-end
};

// @stainlex-slot testIdempotencyHeader
const idempotencyHeader = 'Idempotency-Key';
// @stainlex-slot-end

/** A client, and the idempotency header each of its attempts sent: `null` when it sent none. */
interface IRecordedClient {
  client: StainlexClient;
  sentHeaders: Array<string | null>;
}

/** Builds a client whose `fetch` answers each attempt with the next status, and records its headers. */
const recordClient = (statuses: number[]): IRecordedClient => {
  const sentHeaders: Array<string | null> = [];
  const fetch = (_url: RequestInfo, init: RequestInit = {}): Promise<Response> => {
    sentHeaders.push(new Headers(init.headers).get(idempotencyHeader));
    const status = statuses[sentHeaders.length - 1] ?? 200;
    return Promise.resolve(
      new Response(status === 200 ? '{}' : null, {
        status,
        headers: { 'Content-Type': 'application/json', 'Retry-After-Ms': '0' },
      }),
    );
  };
  const client = new StainlexClient({ ...requiredOptions, baseURL: 'http://localhost:5000/', fetch });
  return { client, sentHeaders };
};

describe('idempotency key', () => {
  test('a POST sends a generated key', async () => {
    const { client, sentHeaders } = recordClient([200]);

    await client.post('/foo');

    expect(sentHeaders[0]).toMatch(/^stainless-node-retry-/);
  });

  test('a GET sends no key', async () => {
    const { client, sentHeaders } = recordClient([200]);

    await client.get('/foo');

    expect(sentHeaders).toEqual([null]);
  });

  test("a call's own key is sent as it is", async () => {
    const { client, sentHeaders } = recordClient([200]);

    await client.post('/foo', { idempotencyKey: 'my-key' });

    expect(sentHeaders).toEqual(['my-key']);
  });

  test('two calls send two different keys', async () => {
    const { client, sentHeaders } = recordClient([200, 200]);

    await client.post('/foo');
    await client.post('/foo');

    expect(sentHeaders[0]).not.toEqual(sentHeaders[1]);
  });

  test('a retried attempt sends the same key as the attempt it retries', async () => {
    const { client, sentHeaders } = recordClient([503, 200]);

    await client.post('/foo');

    expect(sentHeaders).toHaveLength(2);
    expect(sentHeaders[1]).toEqual(sentHeaders[0]);
    expect(sentHeaders[0]).not.toBeNull();
  });
});
