import type { JsonValue } from '@stainlex/config';

import type { IExpectedError } from './i-expected-error.js';
import type { IExpectedResponse } from './i-expected-response.js';

/**
 * What one call must end in.
 */
export interface IScenarioOutcome {
  /** Deep-equal JSON: the data, the item array, one item array per page, or `data`, by mode. */
  result?: JsonValue;
  /** The error the call ends in. */
  error?: IExpectedError;
  /** The raw response; only for a `withResponse` call. */
  response?: IExpectedResponse;
  /** One outcome per run; exactly when the call is `concurrent`, with `concurrency` entries. */
  runs?: IScenarioOutcome[];
}
