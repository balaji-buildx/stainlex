/**
 * The part of a GitHub Actions workflow file that the generated preview workflows' spec reads
 * (M6 task 589). The keys are the workflow syntax's own; UNCONFIRMED, not a pinned read of GitHub's
 * docs.
 */
export interface IWorkflowFile {
  /** The workflow's name, which a `workflow_run` trigger names. */
  name: string;
  /** Each event that starts it, by name, with its filters or `null` for none. */
  on: Readonly<Record<string, IWorkflowTrigger | null>>;
  /** The token's permissions for every job, by scope. */
  permissions: Readonly<Record<string, string>>;
  /** The jobs, by id. */
  jobs: Readonly<Record<string, IWorkflowJob>>;
}

/**
 * The filters of one trigger.
 */
export interface IWorkflowTrigger {
  /** For `workflow_run`: the workflows, by name, whose runs start this one. */
  workflows?: readonly string[];
  /** The activity types that start it. */
  types?: readonly string[];
}

/**
 * One job.
 */
export interface IWorkflowJob {
  /** The condition the job runs under. */
  if?: string;
  /** The job's own permissions, which replace the workflow's. */
  permissions?: Readonly<Record<string, string>>;
  /** The runner label. */
  'runs-on': string;
  /** The steps, in order. */
  steps: readonly IWorkflowStep[];
}

/**
 * One step.
 */
export interface IWorkflowStep {
  /** The action it runs, as `<owner>/<repository>[/<path>]@<ref>`. */
  uses?: string;
  /** The shell script it runs. */
  run?: string;
  /** The condition the step runs under. */
  if?: string;
  /** Whether the job goes on, and stays green, when this step fails. */
  'continue-on-error'?: boolean;
  /** The action's inputs. */
  with?: Readonly<Record<string, string | boolean>>;
}
