import type { IBreakingChangeWorkflowJob } from './i-breaking-change-workflow-job.js';

/**
 * The parsed `detect-breaking-changes.yml`, as far as the specs read it.
 */
export interface IBreakingChangeWorkflowDocument {
  /** The triggers: the branches a pull request must target. */
  readonly on: { readonly pull_request: { readonly branches: readonly string[] } };
  /** The jobs, by key. */
  readonly jobs: Readonly<Record<string, IBreakingChangeWorkflowJob>>;
}
