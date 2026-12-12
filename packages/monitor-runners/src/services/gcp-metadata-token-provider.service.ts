import type { IClock } from '@stainlex/writer-kit';
import type { IHttpRequester } from '@stainlex/monitor';

import {
  gcpMetadataFlavor,
  gcpMetadataFlavorHeader,
  gcpMetadataOrigin,
  gcpRequestTimeoutMs,
  gcpTokenExpirySkewMs,
  gcpTokenPath,
} from '../constants/gcp-endpoint.constant.js';
import type { IGcpTokenResponse } from '../interfaces/i-gcp-token-response.js';
import type { IGcpTokenProvider } from '../ports/gcp-token-provider.port.js';

/** A fetched token and the instant it must be replaced. */
interface ICachedToken {
  token: string;
  replaceAtMs: number;
}

/**
 * Gives the Cloud Run service account's access token from the metadata server (F48, M16 task 1040, G18).
 *
 * @remarks
 * One `GET` per token lifetime: the token is kept until {@link gcpTokenExpirySkewMs} before its expiry, read from
 * `IClock`, and callers that arrive while a fetch is under way share it. A failure rejects with the cause and never
 * a token, so no message or log carries one.
 */
export class GcpMetadataTokenProvider implements IGcpTokenProvider {
  private cached: ICachedToken | null = null;
  private pending: Promise<string> | null = null;

  /**
   * @param httpRequester - sends the `GET`.
   * @param clock - gives the instant a token's expiry is measured from.
   * @param origin - the metadata server's origin; specs point it at a fake.
   */
  constructor(
    private readonly httpRequester: IHttpRequester,
    private readonly clock: IClock,
    private readonly origin: string = gcpMetadataOrigin,
  ) {}

  /**
   * Gives a token that is still valid, fetching one only when the cached one is near its expiry.
   *
   * @returns the OAuth access token; rejects when the metadata server cannot be reached or answers badly.
   */
  getToken(): Promise<string> {
    if (this.cached !== null && this.clock.now().getTime() < this.cached.replaceAtMs) {
      return Promise.resolve(this.cached.token);
    }
    this.pending ??= this.fetchToken().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async fetchToken(): Promise<string> {
    const exchange = await this.httpRequester.send(
      {
        method: 'GET',
        url: `${this.origin}${gcpTokenPath}`,
        headers: { [gcpMetadataFlavorHeader]: gcpMetadataFlavor },
        body: null,
        timeoutMs: gcpRequestTimeoutMs,
        allowedHosts: [],
      },
      AbortSignal.timeout(gcpRequestTimeoutMs),
    );
    if (exchange.failure !== null) {
      throw new Error(`The metadata server could not be reached: ${exchange.failure.reason}`);
    }
    if (exchange.status !== 200) {
      throw new Error(`The metadata server answered ${String(exchange.status)} for the token`);
    }
    const response = this.parse(exchange.body);
    this.cached = {
      token: response.access_token,
      replaceAtMs: this.clock.now().getTime() + response.expires_in * 1000 - gcpTokenExpirySkewMs,
    };
    return response.access_token;
  }

  private parse(body: Uint8Array): IGcpTokenResponse {
    let response: unknown;
    try {
      response = JSON.parse(new TextDecoder().decode(body));
    } catch {
      throw new Error('The metadata server answered a token that is not JSON');
    }
    if (
      typeof response === 'object' &&
      response !== null &&
      'access_token' in response &&
      typeof response.access_token === 'string' &&
      'expires_in' in response &&
      typeof response.expires_in === 'number'
    ) {
      return { access_token: response.access_token, expires_in: response.expires_in };
    }
    throw new Error('The metadata server answered a token without access_token and expires_in');
  }
}
