import type { ILocatedSchemaNode } from './i-located-schema-node.js';

/** The resolved events of one webhook-unwrap method (F17): their bodies and the operations they sit on. */
export interface IWebhookEventBodies {
  /** Each event operation's JSON request body schema, located, in event order. */
  bodies: ILocatedSchemaNode[];
  /** The JSON pointer of each event operation, `/webhooks/<name>/<verb>`, in the same order. */
  operationPointers: string[];
}
