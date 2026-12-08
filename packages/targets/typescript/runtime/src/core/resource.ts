import type { BaseStainlexClient } from '../client';

export abstract class APIResource {
  // @stainlex-slot resourceKey
  /**
   * The client property path that reaches the resource. A resource accessible as
   * `client.resource.subresource` has a property
   * `static override readonly _key = Object.freeze(['resource', 'subresource'] as const);`.
   */
  static readonly _key: readonly string[] = [];
  // @stainlex-slot-end
  protected _client: BaseStainlexClient;

  constructor(client: BaseStainlexClient) {
    this._client = client;
  }
}
