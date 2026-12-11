import type { IRunscopeFixtureAuth } from './i-runscope-fixture-auth.js';
import type { IRunscopeFixtureEmails } from './i-runscope-fixture-emails.js';
import type { IRunscopeFixtureIntegration } from './i-runscope-fixture-integration.js';

/**
 * A Runscope environment export. Its shape is UNCONFIRMED (raw 10 section 1.4); only the keys the fixture specs read.
 */
export interface IRunscopeFixtureEnvironment {
  /** The environment id; UNCONFIRMED. */
  id: string;
  /** The environment's auth. */
  auth?: IRunscopeFixtureAuth;
  /** The email notification settings. */
  emails?: IRunscopeFixtureEmails;
  /** The third-party integrations. */
  integrations?: IRunscopeFixtureIntegration[];
}
