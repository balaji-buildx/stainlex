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
  /** The group whose runs queue one at a time, when there is one. */
  concurrency?: IWorkflowConcurrency;
  /** The jobs, by id. */
  jobs: Readonly<Record<string, IWorkflowJob>>;
}

/**
 * A workflow's `concurrency`.
 */
export interface IWorkflowConcurrency {
  /** The group's name. */
  group: string;
  /** Whether a new run cancels the one in progress, rather than waiting for it. */
  'cancel-in-progress': boolean;
  /** How many runs may wait in the group (`max`), when set; UNCONFIRMED. */
  queue?: string;
}

/**
 * The filters of one trigger.
 */
export interface IWorkflowTrigger {
  /** For `push`: the branches whose pushes start this one. */
  branches?: readonly string[];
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
  /** The step's id, which later steps read its outputs by. */
  id?: string;
  /** The action it runs, as `<owner>/<repository>[/<path>]@<ref>`. */
  uses?: string;
  /** The shell script it runs. */
  run?: string;
  /** The condition the step runs under. */
  if?: string;
  /** The action's inputs. */
  with?: Readonly<Record<string, string | boolean>>;
}
