import type { TypeReference } from './i-type-reference.js';

/**
 * One side's events of a `websocket` method (F14): the discriminated union, less its skipped
 * variants, and the property that tells them apart.
 */
export interface IWebSocketEvent {
  /** The union of the events. */
  type: TypeReference;
  /** The union's `discriminator.propertyName`. */
  discriminator: string;
}
