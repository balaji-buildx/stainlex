import type { IWebSocketMethodModel } from '@stainlex/sdk-model';

import type { IResourceLocation } from './i-resource-location.js';
import type { IWebSocketNames } from './i-web-socket-names.js';

/** What every WebSocket class of one resource is written from. */
export interface IWebSocketClassScope {
  /** The resource, whose file declares the event and query types. */
  location: IResourceLocation;
  /** Its written websocket method. */
  method: IWebSocketMethodModel;
  /** The names of its classes and types. */
  names: IWebSocketNames;
  /** The SDK's client class, which the classes take, for example `Acme`. */
  clientClassName: string;
  /**
   * The handshake's `__security` literal, as an HTTP method of the client writes it
   * (`SecurityRequirementService.renderRequirement`), or `null` without per-endpoint security, when
   * the classes pass the caller's options alone and every credential is sent.
   */
  securityRequirement: string | null;
}
