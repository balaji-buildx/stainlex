import type { TypeReference } from '@stainlex/sdk-model';

import type { TypePosition } from '../enums/type-position.enum.js';

/**
 * One type a resource file declares for one of its non-HTTP methods: a websocket method's event
 * union or handshake query (F14), or a webhook-unwrap method's event union (F17).
 */
export interface IMethodOwnedType {
  /** The declared name, for example `RealtimeServerEvent` or `WebhooksUnwrapEvent`. */
  name: string;
  /** The type, from the SDK model's method. */
  type: TypeReference;
  /**
   * Where it is written: the request position for what the client sends (websocket client events
   * and the query), the response position for what it receives (server events, webhook events).
   */
  position: TypePosition;
  /**
   * What kind of declaration it is, for the findings on it: `websocket type` or `webhook event
   * type`.
   */
  declaredKind: string;
  /** The method's config key, which locates findings on the type. */
  configKeyPath: string;
}
