import type { IDriverError } from './i-driver-error';
import type { JsonValue } from './i-json-value';

/**
 * How one call ended, as the driver reports it. A call that did not run, because of a fault, is `{}`.
 *
 * @remarks
 * Mirrors the fields of `IDriverCallOutcome` in `@stainlex/conformance` that the `await` mode writes
 * (see `i-json-value.ts`).
 */
export interface IDriverCallOutcome {
  /** The JSON the call returned. */
  result?: JsonValue;
  /** The error the call ended in. */
  error?: IDriverError;
}
