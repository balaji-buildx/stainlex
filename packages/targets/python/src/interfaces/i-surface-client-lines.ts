/**
 * Where a pinned `_client.py` shows the client-level checklist items (test support, M5 task 428).
 */
export interface ISurfaceClientLines {
  /** The configured client name, such as `Isaacus`. */
  readonly name: string;
  /** The environment-variable prefix of the key, such as `ISAACUS`. */
  readonly prefix: string;
  /** The sync class, the async class, `Client = …` and `AsyncClient = …`. */
  readonly classes: readonly [number, number, number, number];
  /** The two `os.environ.get("<PREFIX>_API_KEY")` reads, sync then async. */
  readonly apiKey: readonly [number, number];
  /** The sync raw, sync streaming, async raw and async streaming wrapper properties. */
  readonly wrappers: readonly [number, number, number, number];
  /** The two `with_options = copy` lines, sync then async. */
  readonly withOptions: readonly [number, number];
}
