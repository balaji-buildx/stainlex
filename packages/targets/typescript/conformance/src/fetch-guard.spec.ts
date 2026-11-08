import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { installFetchGuard } from './fetch-guard';

const serverOrigin = 'http://127.0.0.1:4555';
const fixtureHostSuffix = '.conformance.invalid';

/** The `fetch` in place before each case, restored after it so no case leaks its guard. */
let unguardedFetch: typeof fetch;
/** Every URL the stand-in for the real `fetch` was asked for, as text. */
let fetchedUrls: string[];
/** Every input the stand-in received, as given. */
let fetchedInputs: Array<string | URL | Request>;
/** Every `init` the stand-in received, as given. */
let fetchedInits: Array<RequestInit | undefined>;

beforeEach(() => {
  unguardedFetch = globalThis.fetch;
  fetchedUrls = [];
  fetchedInputs = [];
  fetchedInits = [];
  globalThis.fetch = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    fetchedUrls.push(input instanceof Request ? input.url : String(input));
    fetchedInputs.push(input);
    fetchedInits.push(init);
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

  it('keeps a path that starts with // on the server, never on the host it names', async () => {
    const origins = installFetchGuard(serverOrigin, fixtureHostSuffix);

    await fetch('https://api.conformance.invalid//evil.com/x?a=1');

    expect(fetchedUrls).toEqual([`${serverOrigin}//evil.com/x?a=1`]);
    expect(origins.requestedOrigins).toEqual(['https://api.conformance.invalid']);
  });

  it('rewrites a URL object input', async () => {
    installFetchGuard(serverOrigin, fixtureHostSuffix);

    await fetch(new URL('https://api.conformance.invalid/accounts?a=1'));

    expect(fetchedUrls).toEqual([`${serverOrigin}/accounts?a=1`]);
  });

  it('rewrites a Request input, keeps its method, and passes init once, unchanged', async () => {
    installFetchGuard(serverOrigin, fixtureHostSuffix);
    const init: RequestInit = { headers: { 'x-a': '1' } };

    await fetch(
      new Request('https://api.conformance.invalid/accounts?a=1', { method: 'DELETE' }),
      init,
    );

    expect(fetchedUrls).toEqual([`${serverOrigin}/accounts?a=1`]);
    expect((fetchedInputs[0] as Request).method).toBe('DELETE');
    expect(fetchedInits).toEqual([init]);
  });

  it('rewrites a Request with a streamed body, keeping the body', async () => {
    installFetchGuard(serverOrigin, fixtureHostSuffix);
    const body = new Blob(['{"a":1}']).stream();
    const request = new Request('https://api.conformance.invalid/accounts', {
      method: 'POST',
      body,
      duplex: 'half',
    });

    await fetch(request);

    expect(fetchedUrls).toEqual([`${serverOrigin}/accounts`]);
    expect(await (fetchedInputs[0] as Request).text()).toBe('{"a":1}');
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

  it('refuses http://localhost', async () => {
    const origins = installFetchGuard(serverOrigin, fixtureHostSuffix);

    await expect(fetch('http://localhost/x')).rejects.toThrow(TypeError);
    expect(fetchedUrls).toEqual([]);
    expect(origins.refusedOrigins).toEqual(['http://localhost']);
  });

  it('refuses every retry of a refused origin, records it once, and still serves a fixture host after', async () => {
    const origins = installFetchGuard(serverOrigin, fixtureHostSuffix);

    await expect(fetch('http://example.com/x')).rejects.toThrow(TypeError);
    await expect(fetch('http://example.com/x')).rejects.toThrow(TypeError);
    await expect(fetch('http://example.com/x')).rejects.toThrow(TypeError);
    await fetch('https://api.conformance.invalid/accounts');

    expect(fetchedUrls).toEqual([`${serverOrigin}/accounts`]);
    expect(origins.requestedOrigins).toEqual([
      'http://example.com',
      'https://api.conformance.invalid',
    ]);
    expect(origins.refusedOrigins).toEqual(['http://example.com']);
  });
});
