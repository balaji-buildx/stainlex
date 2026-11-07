import type { TypeReference } from '@stainlex/sdk-model';

import type { TypePosition } from '../enums/type-position.enum.js';

/**
 * One type a resource file declares for its websocket method (F14): an event union or the
 * handshake query.
 */
export interface IWebSocketType {
  /** The declared name, for example `RealtimeServerEvent`. */
  name: string;
  /** The type, from the SDK model's websocket method. */
  type: TypeReference;
  /**
   * Where it is written: the request position for what the client sends (its events and the
   * query), the response position for the server's events.
   */
  position: TypePosition;
  /** The websocket method's config key, which locates findings on the type. */
  configKeyPath: string;
}
