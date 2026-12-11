import type { IRunscopeFixtureAuth } from './i-runscope-fixture-auth.js';
import type { IRunscopeFixtureCheck } from './i-runscope-fixture-check.js';
import type { IRunscopeFixtureScript } from './i-runscope-fixture-script.js';

/**
 * One step of a Runscope test export (raw 10 section 1.4); only the keys the fixture specs read.
 */
export interface IRunscopeFixtureStep {
  /** The step type. */
  step_type: string;
  /** The URL; request steps only. */
  url?: string;
  /** The HTTP method; request steps only. */
  method?: string;
  /** The step's auth. */
  auth?: IRunscopeFixtureAuth;
  /** The step's assertions. */
  assertions?: IRunscopeFixtureCheck[];
  /** The step's variable extractions. */
  variables?: IRunscopeFixtureCheck[];
  /** The step's after-response scripts. */
  scripts?: IRunscopeFixtureScript[];
  /** The step's before-request scripts. */
  before_scripts?: string[];
}
