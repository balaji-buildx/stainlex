import type { IScenarioExpectation } from './i-scenario-expectation.js';

/**
 * A target whose expectation differs from the scenario's, under the editions named (F20 policy rule 2).
 */
export interface IDivergence {
  /** The target, such as `ruby`. */
  target: string;
  /** The editions it applies under, such as `ruby.2025-10-08`. */
  editions: string[];
  /** What that target is expected to do instead. */
  expect: IScenarioExpectation;
}
