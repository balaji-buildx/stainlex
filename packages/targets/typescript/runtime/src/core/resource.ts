import type { BaseStainlexClient } from '../client';

export abstract class APIResource {
  protected _client: BaseStainlexClient;

  constructor(client: BaseStainlexClient) {
    this._client = client;
  }
}
