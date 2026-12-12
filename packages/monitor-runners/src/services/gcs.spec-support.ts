import { NodeHttpRequester } from '@stainlex/monitor';
import { FakeClock, LoopbackOnlyHttpRequester } from '@stainlex/monitor/test-support';

import type { IGcpTokenProvider } from '../ports/gcp-token-provider.port.js';
import { JsonApiGcsObjectClient } from './json-api.gcs-object-client.js';

/** A token provider that always gives the same token, so a store spec needs no metadata server. */
export class FixedTokenProvider implements IGcpTokenProvider {
  /** @returns the fixed token. */
  getToken(): Promise<string> {
    return Promise.resolve('fixed-token');
  }
}

/** A token provider whose token cannot be had, as when the metadata server is down. */
export class FailingTokenProvider implements IGcpTokenProvider {
  /** @returns a rejection naming the cause, as the real provider's. */
  getToken(): Promise<string> {
    return Promise.reject(new Error('The metadata server could not be reached: refused'));
  }
}

/**
 * Builds the production Cloud Storage client over a loopback requester, pointed at a fake server.
 *
 * @param origin - the fake server's origin.
 * @param tokenProvider - gives the token; a fixed one by default.
 * @returns the client.
 */
export function createGcsClient(
  origin: string,
  tokenProvider: IGcpTokenProvider = new FixedTokenProvider(),
): JsonApiGcsObjectClient {
  return new JsonApiGcsObjectClient(
    new LoopbackOnlyHttpRequester(new NodeHttpRequester(new FakeClock())),
    tokenProvider,
    origin,
  );
}
