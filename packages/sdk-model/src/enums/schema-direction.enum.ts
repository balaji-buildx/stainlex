/**
 * Which side of the wire a schema is typed for (F19): a request leaves out the properties marked
 * `readOnly`, a response those marked `writeOnly`.
 */
export enum SchemaDirection {
  /** A request body: `readOnly` properties are the server's to set, so they are left out. */
  request = 'request',
  /** A response: `writeOnly` properties are never returned, so they are left out. */
  response = 'response',
}
