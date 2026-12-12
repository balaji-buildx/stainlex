import type { IRunscopeStep } from './i-runscope-step.js';

/**
 * A Runscope test export (raw 10 section 1.4, the example gist), keys as the vendor writes them.
 *
 * @remarks
 * The same shape is a test's detail from the API (task 951), which also carries the keys below marked UNCONFIRMED.
 */
export interface IRunscopeTestExport {
  /** The test name. */
  name: string;
  /**
   * The export format version: the string `"1.0"` in a real export and the BlazeMeter test-detail spec, a number in
   * the example gist.
   */
  version?: string | number;
  /** When it was exported, as a Unix timestamp. */
  exported_at?: number;
  /** What the test does; a real export writes `null` for none, read as absent. */
  description?: string | null;
  /** The CI trigger URL. */
  trigger_url?: string;
  /** The test's steps, in order. */
  steps: IRunscopeStep[];
}
