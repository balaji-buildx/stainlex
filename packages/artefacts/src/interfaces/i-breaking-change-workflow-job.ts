/**
 * One job of the parsed `detect-breaking-changes.yml`, as far as the specs read it.
 */
export interface IBreakingChangeWorkflowJob {
  /** The job's display name. */
  readonly name: string;
  /** The steps, in order: an action reference, a shell command, or neither. */
  readonly steps: readonly IBreakingChangeWorkflowStep[];
}

/** One step of a parsed workflow job. */
export interface IBreakingChangeWorkflowStep {
  /** The action the step uses, e.g. `actions/checkout@v6`. */
  readonly uses?: string;
  /** The shell command the step runs. */
  readonly run?: string;
}
