import type { IMethodModel } from './i-method-model.js';
import type { IWebSocketMethodModel } from './i-web-socket-method-model.js';

/**
 * What one resource's configured methods map to (F6, F14): its bound methods and its WebSocket
 * method.
 */
export interface IResourceMethods {
  /** The methods that could be bound, `http` and `alias`, in the config's source order. */
  methods: IMethodModel[];
  /** Its one WebSocket method, or `null` when it declares none or none could be built. */
  webSocketMethod: IWebSocketMethodModel | null;
}
