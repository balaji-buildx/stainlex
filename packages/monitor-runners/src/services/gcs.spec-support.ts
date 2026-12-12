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

/**
 * Builds the production Cloud Storage client over a loopback requester, pointed at a fake server.
 *
 * @param origin - the fake server's origin.
 * @returns the client.
 */
export function createGcsClient(origin: string): JsonApiGcsObjectClient {
  return new JsonApiGcsObjectClient(
    new LoopbackOnlyHttpRequester(new NodeHttpRequester(new FakeClock())),
    new FixedTokenProvider(),
    origin,
  );
}
