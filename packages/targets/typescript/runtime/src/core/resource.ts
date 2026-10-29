import type { StainlexClient } from '../client';

export abstract class APIResource {
  protected _client: StainlexClient;

  constructor(client: StainlexClient) {
    this._client = client;
  }
}
