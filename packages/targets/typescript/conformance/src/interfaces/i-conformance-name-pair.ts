/**
 * One option name in the name map: the neutral spelling a scenario uses and the SDK's member name.
 *
 * @remarks
 * Mirrors writer-kit's `IConformanceNamePair`, which the target's conformance driver writes into
 * `conformance/name-map.json`; the template cannot import writer-kit (see `i-json-value.ts`).
 */
export interface IConformanceNamePair {
  /** The neutral name, as `stainless.yml` spells it, for example `max_retries`. */
  neutral: string;
  /** The SDK's member name, for example `maxRetries`. */
  target: string;
}
