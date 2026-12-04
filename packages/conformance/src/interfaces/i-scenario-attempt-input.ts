import type { IScenarioCall } from './i-scenario-call.js';
import type { IScenarioExpectation } from './i-scenario-expectation.js';
import type { IScriptedRoute } from './i-scripted-route.js';

/**
 * What one attempt of a scenario runs: the same on every re-run (unconfirmed name).
 */
export interface IScenarioAttemptInput {
  /** The routes the scripted server answers with: the divergence's, else the scenario's. */
  routes: readonly IScriptedRoute[];
  /** The calls, with each file argument already written. */
  calls: IScenarioCall[];
  /** The driver's time limit, in milliseconds. */
  timeoutMs: number;
  /** What the attempt is compared against: the divergence's, else the scenario's. */
  expectation: IScenarioExpectation;
}
