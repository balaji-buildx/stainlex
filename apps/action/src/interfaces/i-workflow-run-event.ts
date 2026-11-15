/**
 * The part of a `workflow_run` event's payload that the comment mode reads (M6 task 589).
 *
 * @remarks
 * The field names and types follow the webhook schema `webhook-workflow-run-completed` in GitHub's
 * OpenAPI description, pinned at `github/rest-api-description` commit `e4d3628f` (retrieved
 * 2026-11-12; `test/reference/github-rest-api-description-e4d3628f/`). The file is the runner's own,
 * written by GitHub rather than by the pull request's code, so it is typed rather than validated,
 * as build mode's push event is.
 */
export interface IWorkflowRunEvent {
  /** The run of the preview workflow that completed. */
  workflow_run: IWorkflowRunEventRun;
}

/**
 * The completed run.
 */
export interface IWorkflowRunEventRun {
  /** The event that started the run, such as `pull_request`. */
  event: string;
  /** The branch the run built; `null` when it built no branch. */
  head_branch: string | null;
  /** The commit the run built. */
  head_sha: string;
  /** The repository that holds `head_branch`: a fork's, for a pull request from a fork. */
  head_repository: IWorkflowRunEventRepository;
  /** The pull requests GitHub associates with the run. */
  pull_requests: readonly IWorkflowRunEventPull[];
}

/**
 * The run's head repository.
 */
export interface IWorkflowRunEventRepository {
  /** `owner/name`. */
  full_name: string;
  /** The account that owns it; `null` in the schema when there is none. */
  owner: IWorkflowRunEventOwner | null;
}

/**
 * The account that owns the head repository.
 */
export interface IWorkflowRunEventOwner {
  /** The account's login. */
  login: string;
}

/**
 * One pull request GitHub associates with the run.
 */
export interface IWorkflowRunEventPull {
  /** The pull request's number. */
  number: number;
  /** Its head branch and commit. */
  head: IWorkflowRunEventPullHead;
}

/**
 * A pull request's head, as the run's event carries it.
 */
export interface IWorkflowRunEventPullHead {
  /** The head branch. */
  ref: string;
  /** The head commit. */
  sha: string;
}
