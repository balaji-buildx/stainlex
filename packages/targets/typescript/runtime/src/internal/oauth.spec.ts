import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BaseStainlexClient, type ClientOptions } from '../client-base';
import type { Fetch } from './builtin-types';
import { AuthenticationError, BadRequestError, StainlexError } from '../core/error';
import { ClientCredentialsTokenManager, type ClientCredentials } from './oauth';

/** The stand-in's token endpoint, which its `OAuth` scheme fetches tokens from. */
const tokenURL = 'https://auth.example.invalid/oauth/token';

/** What a scripted route answers one request with. */
type RouteAnswer = { status: number; body?: string };

/** A fetch with two routes, the token endpoint and the API, each answering from its own script. */
type RoutedServer = {
  fetch: Fetch;
  /** Each request the token endpoint received. */
  tokenRequests: Request[];
  /** Each request the API received. */
  apiRequests: Request[];
};

/** A token response of `access_token: <token>`, with `expires_in` when it is given. */
function tokenAnswer(token: string, expiresIn?: number): RouteAnswer {
  return {
    status: 200,
    body: JSON.stringify({ access_token: token, token_type: 'bearer', expires_in: expiresIn }),
  };
}

/**
 * Builds a fetch whose token endpoint answers request n with `tokenAnswers[n]`, else a token
 * `t<n+1>` with no expiry, and whose API answers request n with `apiAnswers[n]`, else 200 `{}`.
 */
function routeServer(
  tokenAnswers: readonly RouteAnswer[] = [],
  apiAnswers: readonly RouteAnswer[] = [],
): RoutedServer {
  const server: RoutedServer = {
    tokenRequests: [],
    apiRequests: [],
    fetch: (url, init) => {
      const isTokenRequest = url === tokenURL;
      const requests = isTokenRequest ? server.tokenRequests : server.apiRequests;
      const answer =
        isTokenRequest ?
          (tokenAnswers[requests.length] ?? tokenAnswer(`t${requests.length + 1}`))
        : (apiAnswers[requests.length] ?? { status: 200, body: '{}' });
      requests.push(new Request(url, init));
      return Promise.resolve(
        new Response(answer.body ?? null, {
          status: answer.status,
          headers: { 'content-type': 'application/json' },
        }),
      );
    },
  };
  return server;
}

/** A client of the template's stand-in, whose SDK sets `idempotency.header: Idempotency-Key`. */
class OAuthClient extends BaseStainlexClient {
  protected override idempotencyHeader = 'Idempotency-Key';
}

/** Builds a client on the stand-in base URL holding the client credentials `cid` and `csecret`. */
function buildClient(fetch: Fetch, options: ClientOptions = {}): OAuthClient {
  return new OAuthClient({
    baseURL: 'https://api.example.invalid',
    apiKey: null,
    bearerToken: null,
    clientId: 'cid',
    clientSecret: 'csecret',
    fetch,
    ...options,
  });
}

/** Builds a token manager over the client given, with the credentials `cid` and `csecret`. */
function buildManager(client: BaseStainlexClient): ClientCredentialsTokenManager {
  const credentials: ClientCredentials = { tokenURL, clientID: 'cid', clientSecret: 'csecret' };
  return new ClientCredentialsTokenManager(client, () => credentials);
}

/** The value of one header on each request given, `null` where it was absent. */
function headerOnEach(requests: readonly Request[], name: string): Array<string | null> {
  return requests.map((request) => request.headers.get(name));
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

describe('ClientCredentialsTokenManager (F11 contract 6)', () => {
  it('ten concurrent getToken calls send one token request', async () => {
    const server = routeServer();
    const manager = buildManager(buildClient(server.fetch));

    const tokens = await Promise.all(Array.from({ length: 10 }, () => manager.getToken(['read'])));

    expect(server.tokenRequests).toHaveLength(1);
    expect(new Set(tokens)).toEqual(new Set(['t1']));
  });

  it('the token request is POST with body grant_type=client_credentials&scope=read+write and Authorization: Basic Y2lkOmNzZWNyZXQ=', async () => {
    const server = routeServer();

    await buildManager(buildClient(server.fetch)).getToken(['write', 'read']);

    const [sent] = server.tokenRequests;
    expect(sent?.method).toBe('POST');
    expect(sent?.url).toBe(tokenURL);
    expect(await sent?.text()).toBe('grant_type=client_credentials&scope=read+write');
    expect(sent?.headers.get('authorization')).toBe('Basic Y2lkOmNzZWNyZXQ=');
    expect(sent?.headers.get('content-type')).toBe('application/x-www-form-urlencoded');
  });

  it('a token request with no scopes sends grant_type=client_credentials alone', async () => {
    const server = routeServer();

    await buildManager(buildClient(server.fetch)).getToken([]);

    expect(await server.tokenRequests[0]?.text()).toBe('grant_type=client_credentials');
  });

  it('form-encodes the client id and secret before the Basic pair is base64-encoded (RFC 6749 §2.3.1)', async () => {
    const server = routeServer();
    const credentials: ClientCredentials = { tokenURL, clientID: 'a b', clientSecret: 'p:!' };

    await new ClientCredentialsTokenManager(buildClient(server.fetch), () => credentials).getToken([]);

    expect(server.tokenRequests[0]?.headers.get('authorization')).toBe(`Basic ${btoa('a+b:p%3A%21')}`);
  });

  it('the token request carries no X-Api-Key or Bearer credential of the client', async () => {
    const server = routeServer();
    const client = buildClient(server.fetch, { apiKey: 'k', bearerToken: 'b' });

    await buildManager(client).getToken(['read']);

    const [sent] = server.tokenRequests;
    expect(sent?.headers.get('x-api-key')).toBeNull();
    expect(sent?.headers.get('authorization')).toBe('Basic Y2lkOmNzZWNyZXQ=');
  });

  it('with expires_in 31 the token is reused at +0.9 s and refetched at +1.1 s', async () => {
    const server = routeServer([tokenAnswer('t1', 31), tokenAnswer('t2', 31)]);
    const manager = buildManager(buildClient(server.fetch));
    const start = Date.now();

    const first = await manager.getToken(['read']);
    vi.setSystemTime(start + 900);
    const reused = await manager.getToken(['read']);
    vi.setSystemTime(start + 1100);
    const refetched = await manager.getToken(['read']);

    expect([first, reused, refetched]).toEqual(['t1', 't1', 't2']);
    expect(server.tokenRequests).toHaveLength(2);
  });

  it('a token with no expires_in is reused until a 401', async () => {
    const server = routeServer(
      [],
      [{ status: 200, body: '{}' }, { status: 200, body: '{}' }, { status: 401 }],
    );
    const client = buildClient(server.fetch);
    vi.setSystemTime(Date.now() + 365 * 24 * 60 * 60 * 1000);

    await client.get('/x');
    await client.get('/x');
    await client.get('/x');

    expect(server.tokenRequests).toHaveLength(2);
    expect(headerOnEach(server.apiRequests, 'authorization')).toEqual([
      'Bearer t1',
      'Bearer t1',
      'Bearer t1',
      'Bearer t2',
    ]);
  });

  it('scopes [read] and [write] keep two tokens; [write, read] reuses [read, write]', async () => {
    const server = routeServer();
    const manager = buildManager(buildClient(server.fetch));

    const read = await manager.getToken(['read']);
    const write = await manager.getToken(['write']);
    const readWrite = await manager.getToken(['read', 'write']);
    const writeRead = await manager.getToken(['write', 'read', 'read']);

    expect([read, write, readWrite, writeRead]).toEqual(['t1', 't2', 't3', 't3']);
    expect(server.tokenRequests).toHaveLength(3);
  });

  it('a rejected token request clears the entry, and the next call refetches', async () => {
    const server = routeServer([{ status: 400, body: '{}' }]);
    const manager = buildManager(buildClient(server.fetch));

    const failure = await manager.getToken(['read']).catch((error: unknown) => error);
    const token = await manager.getToken(['read']);

    expect(failure).toBeInstanceOf(BadRequestError);
    expect(token).toBe('t2');
    expect(server.tokenRequests).toHaveLength(2);
  });

  it('token 503, 503, 200 succeeds after two retries', async () => {
    const server = routeServer([{ status: 503 }, { status: 503 }, tokenAnswer('t1')]);

    const outcome = await settle(buildManager(buildClient(server.fetch)).getToken(['read']));

    expect(outcome).toEqual({ status: 'fulfilled', value: 't1' });
    expect(headerOnEach(server.tokenRequests, 'x-stainless-retry-count')).toEqual(['0', '1', '2']);
  });

  it('access_token missing rejects with "The token endpoint returned no access_token."', async () => {
    const server = routeServer([{ status: 200, body: '{"token_type":"bearer"}' }]);

    const failure = await buildManager(buildClient(server.fetch))
      .getToken(['read'])
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(StainlexError);
    expect(failure).toHaveProperty('message', 'The token endpoint returned no access_token.');
  });

  it('a manager whose credentials are unset rejects with StainlexError before anything is sent', async () => {
    const server = routeServer();

    const failure = await new ClientCredentialsTokenManager(buildClient(server.fetch), () => null)
      .getToken(['read'])
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(StainlexError);
    expect(server.tokenRequests).toHaveLength(0);
  });

  it('invalidate drops only the token still cached: an older token leaves the newer one in place', async () => {
    const server = routeServer();
    const manager = buildManager(buildClient(server.fetch));

    const first = await manager.getToken(['read']);
    manager.invalidate(first);
    const second = await manager.getToken(['read']);
    manager.invalidate(first);
    const kept = await manager.getToken(['read']);

    expect([first, second, kept]).toEqual(['t1', 't2', 't2']);
    expect(server.tokenRequests).toHaveLength(2);
  });
});

describe('the OAuth2 token replay after a 401 (F11 contract 6)', () => {
  it('a 401 refetches once and replays with the same Idempotency-Key and X-Stainless-Retry-Count', async () => {
    const server = routeServer([], [{ status: 401 }]);

    const outcome = await settle(buildClient(server.fetch).post('/x', { body: {} }));

    expect(outcome).toEqual({ status: 'fulfilled', value: {} });
    expect(server.tokenRequests).toHaveLength(2);
    expect(headerOnEach(server.apiRequests, 'authorization')).toEqual(['Bearer t1', 'Bearer t2']);
    const keys = headerOnEach(server.apiRequests, 'idempotency-key');
    expect(keys[0]).not.toBeNull();
    expect(keys[1]).toBe(keys[0]);
    expect(headerOnEach(server.apiRequests, 'x-stainless-retry-count')).toEqual(['0', '0']);
  });

  it('a 401 after a retried 503 replays at once with the retry count of the rejected attempt', async () => {
    const server = routeServer([], [{ status: 503 }, { status: 401 }]);

    const outcome = await settle(buildClient(server.fetch).post('/x', { body: {} }));

    expect(outcome).toEqual({ status: 'fulfilled', value: {} });
    expect(headerOnEach(server.apiRequests, 'x-stainless-retry-count')).toEqual(['0', '1', '1']);
  });

  it('a second 401 rejects with AuthenticationError', async () => {
    const server = routeServer([], [{ status: 401 }, { status: 401 }]);

    const outcome = await settle(buildClient(server.fetch).get('/x'));

    expect(requireRejection(outcome)).toBeInstanceOf(AuthenticationError);
    expect(server.apiRequests).toHaveLength(2);
    expect(server.tokenRequests).toHaveLength(2);
  });

  it('a 401 to a request that sent no OAuth2 token is not replayed', async () => {
    const server = routeServer([], [{ status: 401 }]);
    const client = buildClient(server.fetch, { clientId: null, clientSecret: null, bearerToken: 'b' });

    const outcome = await settle(client.get('/x'));

    expect(requireRejection(outcome)).toBeInstanceOf(AuthenticationError);
    expect(server.apiRequests).toHaveLength(1);
    expect(server.tokenRequests).toHaveLength(0);
  });

  it('a 401 from the token endpoint is not replayed', async () => {
    const server = routeServer([{ status: 401 }]);

    const outcome = await settle(buildClient(server.fetch).get('/x'));

    expect(requireRejection(outcome)).toBeInstanceOf(AuthenticationError);
    expect(server.tokenRequests).toHaveLength(1);
    expect(server.apiRequests).toHaveLength(0);
  });

  it('a withOptions copy fetches its own token', async () => {
    const server = routeServer();
    const client = buildClient(server.fetch);

    await client.get('/x');
    await client.withOptions({}).get('/x');

    expect(server.tokenRequests).toHaveLength(2);
    expect(headerOnEach(server.apiRequests, 'authorization')).toEqual(['Bearer t1', 'Bearer t2']);
  });

  it("the scopes come from the request's __security entry for the scheme", async () => {
    const server = routeServer();

    await buildClient(server.fetch).get('/x', { __security: { oAuth: ['read'] } });

    expect(await server.tokenRequests[0]?.text()).toBe('grant_type=client_credentials&scope=read');
  });

  it('the scopes come from the alternative #selectHelpers picks, not an earlier one it skips (task 45)', async () => {
    const server = routeServer();

    await buildClient(server.fetch).get('/x', {
      __security: [{ apiKeyAuth: true, oAuth: ['admin'] }, { oAuth: ['read'] }],
    });

    expect(await server.tokenRequests[0]?.text()).toBe('grant_type=client_credentials&scope=read');
    expect(server.apiRequests[0]?.headers.get('x-api-key')).toBeNull();
  });
});
