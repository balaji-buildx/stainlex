import type { IFetchGuardOrigins } from './interfaces/i-fetch-guard-origins';

/**
 * Adds an origin to a list unless it is already there, keeping first-use order. The WebSocket guard
 * records its origins through it too.
 *
 * @param origins - the list to add to.
 * @param origin - the origin.
 */
export function recordOrigin(origins: string[], origin: string): void {
  if (!origins.includes(origin)) {
    origins.push(origin);
  }
}

/**
 * Replaces `globalThis.fetch` with the conformance guard (D70, localhost layer 3), before the SDK is
 * loaded.
 *
 * @remarks
 * - Every origin is recorded once, in first-use order.
 * - A host ending in `fixtureHostSuffix` (`.conformance.invalid`, which never resolves) is sent to the
 *   scripted server: the scheme, host and port become `serverOrigin`'s, and the path and query stay.
 * - A `Request` input is rebuilt on the rewritten URL from its own fields (`new Request(url, request)`,
 *   which carries a streamed body's `duplex`), and `init` is passed to the real `fetch` once, as given.
 * - Any other origin is recorded as refused, and the fetch rejects with
 *   `TypeError('conformance: refused origin <origin>')` without reaching the network.
 *
 * @param serverOrigin - the scripted server's origin, `http://127.0.0.1:<port>`.
 * @param fixtureHostSuffix - the host suffix of a fixture origin.
 * @returns the origins seen, filled in as the SDK fetches.
 */
export function installFetchGuard(
  serverOrigin: string,
  fixtureHostSuffix: string,
): IFetchGuardOrigins {
  const origins: IFetchGuardOrigins = { requestedOrigins: [], refusedOrigins: [] };
  const unguardedFetch = globalThis.fetch;

  globalThis.fetch = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : input);

    recordOrigin(origins.requestedOrigins, url.origin);

    if (!url.hostname.endsWith(fixtureHostSuffix)) {
      recordOrigin(origins.refusedOrigins, url.origin);
      return Promise.reject(new TypeError(`conformance: refused origin ${url.origin}`));
    }

    // Assigned rather than resolved against the server, so a path such as `//evil.com/x` stays a
    // path on the server and cannot name another host.
    const rewritten = new URL(serverOrigin);

    rewritten.pathname = url.pathname;
    rewritten.search = url.search;

    return unguardedFetch(
      input instanceof Request ? new Request(rewritten, input) : rewritten,
      init,
    );
  };

  return origins;
}
