import type { BaseStainlexClient } from '../client';
import * as Errors from '../core/error';
import { toBase64 } from './utils/base64';

/**
 * What an OAuth2 client-credentials token is requested with: the token endpoint, and the client's id
 * and secret.
 */
export type ClientCredentials = { tokenURL: string; clientID: string; clientSecret: string };

/**
 * The parts of a token endpoint's successful response the client reads (RFC 6749 §5.1). Each is
 * optional here because the server's answer is checked, not trusted.
 */
type TokenResponse = { access_token?: string; token_type?: string; expires_in?: number };

/** A token the endpoint issued, and the time after which it is no longer used, if it has one. */
type IssuedToken = { token: string; staleAt: number | null };

/** One scope set's token: the request for it, shared by every caller, and the token once issued. */
type TokenEntry = { request: Promise<IssuedToken>; issued: IssuedToken | null };

/** How long before its `expires_in` deadline a token is replaced, in seconds. */
const expirySkewSeconds = 30;

/**
 * Encodes a value the way an `application/x-www-form-urlencoded` body does, which the client id and
 * secret are encoded with before they are paired (RFC 6749 §2.3.1).
 */
const formEncode = (value: string): string => new URLSearchParams([['', value]]).toString().slice(1);

/**
 * Fetches, caches and refreshes the OAuth2 client-credentials tokens of one client.
 *
 * Each set of scopes has its own token, fetched on the first request that needs it. Concurrent
 * callers share one token request, and a failed request is forgotten, so the next caller tries again.
 * A token is reused until 30 seconds before its `expires_in` deadline, or, with no `expires_in`,
 * until it is invalidated.
 */
export class ClientCredentialsTokenManager {
  #client: BaseStainlexClient;
  #credentials: () => ClientCredentials | null;
  #entries = new Map<string, TokenEntry>();

  /**
   * @param client - the client the token requests are sent with, so they follow its retry policy.
   * @param credentials - reads the client's credentials when a token is requested, `null` when they
   *   are not all set.
   */
  constructor(client: BaseStainlexClient, credentials: () => ClientCredentials | null) {
    this.#client = client;
    this.#credentials = credentials;
  }

  /**
   * The token for a set of scopes: the cached one while it is fresh, else a new one. The order and
   * repeats of `scopes` do not matter.
   *
   * @throws {StainlexError} when the credentials are unset, or the endpoint returns no `access_token`.
   * @throws {APIError} when the token request fails after its retries.
   */
  async getToken(scopes: readonly string[]): Promise<string> {
    const scopeSet = [...new Set(scopes)].sort();
    const key = scopeSet.join(' ');
    const cached = this.#entries.get(key);
    if (cached !== undefined) {
      const { token, staleAt } = await cached.request;
      const isCurrent = this.#entries.get(key) === cached;
      if (isCurrent && (staleAt === null || Date.now() < staleAt)) {
        return token;
      }
      if (isCurrent) {
        this.#entries.delete(key);
      }
    }
    const entry = this.#entries.get(key) ?? this.#startRequest(key, scopeSet);
    return (await entry.request).token;
  }

  /**
   * Stops a token being used, after a server rejected it. Only the token still cached is dropped, so a
   * token that has already been replaced leaves its replacement in place.
   */
  invalidate(token: string): void {
    for (const [key, entry] of this.#entries) {
      if (entry.issued?.token === token) {
        this.#entries.delete(key);
      }
    }
  }

  /**
   * Starts the token request for a scope set and caches it, so concurrent callers share it. A request
   * that fails is removed from the cache if it is still there.
   */
  #startRequest(key: string, scopeSet: readonly string[]): TokenEntry {
    const entry: TokenEntry = { request: this.#requestToken(scopeSet), issued: null };
    this.#entries.set(key, entry);
    entry.request.then(
      (issued) => {
        entry.issued = issued;
      },
      () => {
        if (this.#entries.get(key) === entry) {
          this.#entries.delete(key);
        }
      },
    );
    return entry;
  }

  /**
   * Sends one token request: a form-encoded `POST` of `grant_type=client_credentials`, with the scopes
   * joined by spaces, authenticated with HTTP Basic (RFC 6749 §2.3.1 and §4.4). It sends none of the
   * client's other credentials.
   */
  async #requestToken(scopeSet: readonly string[]): Promise<IssuedToken> {
    const credentials = this.#credentials();
    if (credentials === null) {
      throw new Errors.StainlexError('A token cannot be requested without a client id and secret.');
    }
    const body = new URLSearchParams([['grant_type', 'client_credentials']]);
    if (scopeSet.length > 0) {
      body.set('scope', scopeSet.join(' '));
    }
    const basic = toBase64(`${formEncode(credentials.clientID)}:${formEncode(credentials.clientSecret)}`);
    const response = await this.#client.post<TokenResponse | null | undefined>(credentials.tokenURL, {
      body,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${basic}` },
      __security: {},
    });
    const token = response?.access_token;
    if (typeof token !== 'string') {
      throw new Errors.StainlexError('The token endpoint returned no access_token.');
    }
    const expiresIn = response?.expires_in;
    const staleAt =
      typeof expiresIn === 'number' && Number.isFinite(expiresIn) ?
        Date.now() + (expiresIn - expirySkewSeconds) * 1000
      : null;
    return { token, staleAt };
  }
}
