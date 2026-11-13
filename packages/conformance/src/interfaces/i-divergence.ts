import type { IScenarioExpectation } from './i-scenario-expectation.js';
import type { IScriptedRoute } from './i-scripted-route.js';

/**
 * A target whose expectation differs from the scenario's, under the editions named (F20 policy rule 2).
 *
 * @remarks
 * It is selected for a run by `ScenarioRunService`: its target is the run's, and it lists the edition
 * the fixture builds under for that target, the one the fixture writes or else the target's oldest
 * registered edition (M5 task 401, ruling ON-53).
 */
export interface IDivergence {
  /** The target, such as `ruby`. */
  target: string;
  /** The editions it applies under, such as `ruby.2025-10-08`. */
  editions: string[];
  /** What that target is expected to do instead. */
  expect: IScenarioExpectation;
  /** The routes the scripted server answers instead of the scenario's; absent, the scenario's. */
  routes?: IScriptedRoute[];
  /** How long the driver may run, in milliseconds, instead of `scenarioTimeoutMs`; absent, that. */
  timeoutMs?: number;
}
