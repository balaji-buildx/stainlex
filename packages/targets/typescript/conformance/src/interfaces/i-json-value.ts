/**
 * Any value plain JSON can hold, as the driver's input and the name map carry it.
 *
 * @remarks
 * Mirrors `JsonValue` in `@stainlex/config`. The driver template is compiled beside a generated SDK,
 * where no `@stainlex/*` package exists, so it keeps its own copy of every shape it shares with the
 * harness and writer-kit (the placement rule for `conformance/`).
 */
export type JsonValue = string | number | boolean | null | readonly JsonValue[] | IJsonObject;

/**
 * A JSON object: string keys, each holding a {@link JsonValue}.
 */
export interface IJsonObject {
  readonly [key: string]: JsonValue;
}
