import type { IDivergence } from './i-divergence.js';
import type { IScenarioCall } from './i-scenario-call.js';
import type { IScenarioClient } from './i-scenario-client.js';
import type { IScenarioExpectation } from './i-scenario-expectation.js';
import type { IScriptedRoute } from './i-scripted-route.js';
import type { ITargetException } from './i-target-exception.js';

/**
 * One conformance scenario, as written in `scenarios/<row>/<id>.yml`.
 *
 * @remarks
 * Data, not code, and written with neutral names (D77): config paths, config option spellings and
 * wire names, never a target's casing. There is no `id` key; the file name is the id.
 */
export interface IScenario {
  /** The fixture the SDK is built from: a directory `fixtures/<fixture>/` holding `stainless.yml`. */
  fixture: string;
  /** What the scenario checks, in one sentence. */
  description: string;
  /** How the client is constructed. */
  client: IScenarioClient;
  /** What the scripted server answers, per route. */
  routes: IScriptedRoute[];
  /** The calls the driver makes, in order. */
  calls: IScenarioCall[];
  /** What the server must record and what each call must end in. */
  expect: IScenarioExpectation;
  /** Targets whose expectation differs, under the editions named. Empty in M2a. */
  divergences: IDivergence[];
  /**
   * Targets the scenario is not expected to pass for (M5 task 401). Optional in the file; the loader
   * gives `[]` when it is absent.
   */
  targetExceptions: ITargetException[];
}
