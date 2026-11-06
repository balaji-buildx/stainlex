import type { SchemaDirection } from '../enums/schema-direction.enum.js';

/**
 * One schema URI of a `websocket` method (F14), with what resolving and typing it needs.
 */
export interface IWebSocketSchemaSource {
  /** The method's config key tokens, for example `['resources', 'realtime', 'methods', 'connect']`. */
  methodTokens: readonly string[];
  /** The key that holds the URI: `client_event_schema_uri`, `server_event_schema_uri` or `query_params_schema_uri`. */
  key: string;
  /** The URI as written, or `undefined` when the method does not set it. */
  value: string | undefined;
  /** The side of the wire the schema is typed for: what the client sends is a request. */
  direction: SchemaDirection;
}
