import type { StainlexClient } from '../client';

export abstract class APIResource {
  protected _client: StainlexClient;

  constructor(client: StainlexClient) {
    this._client = client;
  }
}

/**
 * The promise every resource method returns. It resolves to the parsed response body.
 *
 * `.asResponse()` and `.withResponse()`, which expose the raw `Response`, are not available yet.
 */
export class APIPromise<T> extends Promise<T> {}
