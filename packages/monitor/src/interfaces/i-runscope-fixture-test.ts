import type { IRunscopeFixtureStep } from './i-runscope-fixture-step.js';

/**
 * A Runscope test export (raw 10 section 1.4); only the keys the fixture specs read.
 */
export interface IRunscopeFixtureTest {
  /** The test name. */
  name: string;
  /** The test's steps. */
  steps: IRunscopeFixtureStep[];
}
