/**
 * Any value plain JSON can hold, as a parsed YAML or JSON document gives it.
 *
 * @remarks
 * Read-only throughout, so a document passed from one stage to the next cannot be changed in place
 * behind the stage that produced it. A stage that rewrites a document builds a new one.
 */
export type JsonValue = string | number | boolean | null | readonly JsonValue[] | IJsonObject;

/**
 * A JSON object: string keys, each holding a {@link JsonValue}.
 */
export interface IJsonObject {
  readonly [key: string]: JsonValue;
}
