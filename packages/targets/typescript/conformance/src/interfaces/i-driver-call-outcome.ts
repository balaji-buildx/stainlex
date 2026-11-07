import type { IDriverError } from './i-driver-error';
import type { IDriverResponse } from './i-driver-response';
import type { JsonValue } from './i-json-value';

/**
 * How one call ended, as the driver reports it. A call that did not run, because of a fault, is `{}`.
 *
 * @remarks
 * Mirrors `IDriverCallOutcome` in `@stainlex/conformance` (see `i-json-value.ts`).
 */
export interface IDriverCallOutcome {
  /** The JSON the call returned, by mode: the data, the item array, one item array per page, or `data`. */
  result?: JsonValue;
  /** The error the call ended in. */
  error?: IDriverError;
  /** The raw response; only for a `withResponse` call. */
  response?: IDriverResponse;
  /** One outcome per run; only for a `concurrent` call. */
  runs?: IDriverCallOutcome[];
  /** The SDK's name map does not list the call's target, so the call did not run. */
  missing?: true;
}
