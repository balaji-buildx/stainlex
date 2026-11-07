import type { RequestOrder } from '../enums/request-order.enum.js';
import type { IExpectedGap } from './i-expected-gap.js';
import type { IExpectedLogs } from './i-expected-logs.js';
import type { IExpectedRequest } from './i-expected-request.js';
import type { IScenarioOutcome } from './i-scenario-outcome.js';

/**
 * What a scenario expects the server to record and each call to end in.
 */
export interface IScenarioExpectation {
  /** The recorded requests, one for one. */
  requests: IExpectedRequest[];
  /** How recorded requests are matched; arrival order when left out. */
  requestOrder?: RequestOrder;
  /** Measured gaps between recorded requests. */
  gaps?: IExpectedGap[];
  /** One per call, in call order. */
  outcomes: IScenarioOutcome[];
  /** The origins the driver saw before rewriting them, in first-use order. */
  origins?: string[];
  /** What the client's log holds; the client must set `captureLogs`. */
  logs?: IExpectedLogs;
}
