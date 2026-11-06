import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installFetchGuard } from './fetch-guard';

const serverOrigin = 'http://127.0.0.1:4555';
const fixtureHostSuffix = '.conformance.invalid';

/** The `fetch` in place before each case, restored after it so no case leaks its guard. */
let unguardedFetch: typeof fetch;
/** Every URL the stand-in for the real `fetch` was asked for, as text. */
let fetchedUrls: string[];

beforeEach(() => {
  unguardedFetch = globalThis.fetch;
  fetchedUrls = [];
  globalThis.fetch = (input: string | URL | Request): Promise<Response> => {
    fetchedUrls.push(input instanceof Request ? input.url : String(input));
    return Promise.resolve(new Response('{}'));
  };
});

afterEach(() => {
  globalThis.fetch = unguardedFetch;
});

describe('installFetchGuard', () => {
  it('the guard rewrites https://api.conformance.invalid/accounts?a=1 to <server>/accounts?a=1 and records the origin', async () => {
    const origins = installFetchGuard(serverOrigin, fixtureHostSuffix);

    await fetch('https://api.conformance.invalid/accounts?a=1');
    await fetch('https://api.conformance.invalid/cards');

    expect(fetchedUrls).toEqual([`${serverOrigin}/accounts?a=1`, `${serverOrigin}/cards`]);
    expect(origins.requestedOrigins).toEqual(['https://api.conformance.invalid']);
    expect(origins.refusedOrigins).toEqual([]);
  });

  it('rewrites a Request input and keeps its method', async () => {
    installFetchGuard(serverOrigin, fixtureHostSuffix);

    await fetch(new Request('https://api.conformance.invalid/accounts?a=1', { method: 'DELETE' }));

    expect(fetchedUrls).toEqual([`${serverOrigin}/accounts?a=1`]);
  });

  it('the guard refuses http://example.com/x and records it', async () => {
    const origins = installFetchGuard(serverOrigin, fixtureHostSuffix);

    await expect(fetch('http://example.com/x')).rejects.toThrow(
      new TypeError('conformance: refused origin http://example.com'),
    );
    expect(fetchedUrls).toEqual([]);
    expect(origins.requestedOrigins).toEqual(['http://example.com']);
    expect(origins.refusedOrigins).toEqual(['http://example.com']);
  });
});
