import type { IJsonObject } from './i-json-value';

/**
 * One call the driver makes through the SDK, as the harness passes it, with neutral names (D77).
 *
 * @remarks
 * Mirrors `IScenarioCall` in `@stainlex/conformance` (see `i-json-value.ts`). `mode` is the text of
 * the harness's `CallMode`, so the driver can report a mode it does not run as a fault.
 */
export interface IScenarioCall {
  /**
   * The neutral target: resource keys, then the method key, joined with dots. A verb (`get`, `post`,
   * `put`, `patch`, `delete`) the name map has no method for calls the client's helper of that name,
   * with the args `{path, body, query}`.
   */
  target: string;
  /** Arguments by parameter wire name. */
  args?: IJsonObject;
  /** Per-request options by neutral name. */
  requestOptions?: IJsonObject;
  /** How the call is made and what is reported. */
  mode: string;
  /** The abort delay of an `abortAfterMs` call. */
  abortAfterMs?: number;
  /** The run count of a `concurrent` call. */
  concurrency?: number;
  /** How long to wait, in milliseconds, after the previous call settled before starting this one. */
  waitMs?: number;
}
