/**
 * The parts of a GitHub Actions workflow file the template specs read, parsed from its YAML. The key
 * names are GitHub's workflow syntax, UNCONFIRMED: not a pinned read.
 */
export interface IWorkflowTemplate {
  /** The events the workflow runs on, by event name. */
  readonly on: Readonly<Record<string, IWorkflowTrigger | null>>;
  /** The token's permissions, by scope. */
  readonly permissions: Readonly<Record<string, string>>;
  /** The group that serialises runs. */
  readonly concurrency: IWorkflowConcurrency;
  /** The jobs, by id. */
  readonly jobs: Readonly<Record<string, IWorkflowJob>>;
}

/** One event's filters. */
export interface IWorkflowTrigger {
  /** The branches a push or pull request must be on. */
  readonly branches?: readonly string[];
  /** The activity types of the event. */
  readonly types?: readonly string[];
}

/** The `concurrency` setting. */
export interface IWorkflowConcurrency {
  /** The group's name. */
  readonly group: string;
}

/** One job. */
export interface IWorkflowJob {
  /** The condition the job runs under. */
  readonly if?: string;
  /** The steps, in order. */
  readonly steps: readonly IWorkflowStep[];
}

/** One step. */
export interface IWorkflowStep {
  /** The action the step runs. */
  readonly uses?: string;
  /** The action's inputs. */
  readonly with?: Readonly<Record<string, string | number>>;
}
