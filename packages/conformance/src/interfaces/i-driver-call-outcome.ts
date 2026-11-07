import type { JsonValue } from '@stainlex/config';

import type { IDriverError } from './i-driver-error.js';
import type { IDriverResponse } from './i-driver-response.js';

/**
 * How one call ended, as the driver reports it.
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
