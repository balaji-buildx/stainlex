/**
 * The shapes the scripted GitLab API serves and records. Field names follow GitLab's REST
 * documentation (https://docs.gitlab.com/api/merge_requests/, /notes/ and /users/, retrieved
 * 2026-11-14; https://docs.gitlab.com/api/repositories/, retrieved 2026-12-05); the fields are those the adapter reads, plus the ones GitLab's examples show beside them.
 */

/** A user. */
export interface IGitlabUser {
  readonly id: number;
  readonly username: string;
}

/** A merge request as the fake holds and serves it. */
export interface IGitlabMergeRequest {
  readonly id: number;
  readonly iid: number;
  readonly web_url: string;
  readonly source_branch: string;
  readonly target_branch: string;
  title: string;
  description: string;
  state: string;
  reviewers: IGitlabUser[];
  /** When it was opened: always the fake's one fixed time. */
  readonly created_at: string;
}

/** A merge request note as the fake holds and serves it. */
export interface IGitlabNote {
  readonly id: number;
  body: string;
  readonly system: boolean;
}

/** One request the fake received. */
export interface IRecordedGitlabRequest {
  readonly method: string;
  /** The path without its query, as sent (still percent-encoded). */
  readonly path: string;
  readonly rawQuery: string;
  /** The headers, names lower-cased. */
  readonly headers: Readonly<Record<string, string>>;
  readonly bodyText: string;
  /** Whether no route and no scripted failure answered it. */
  readonly isUnscripted: boolean;
}

/** An error answer to give the next request for a method and path. */
export interface IScriptedGitlabFailure {
  readonly method: string;
  readonly path: string;
  readonly status: number;
  readonly message: string;
}

/** The merge requests and notes of one project. */
export interface IGitlabProjectState {
  readonly mergeRequests: IGitlabMergeRequest[];
  readonly notesByIid: Map<number, IGitlabNote[]>;
  /** The file paths seeded at each ref. */
  readonly filesByRef: Map<string, readonly string[]>;
}

/** What a route handler is given. */
export interface IGitlabCall {
  readonly origin: string;
  readonly project: IGitlabProjectState;
  readonly projectPath: string;
  /** Every seeded user. */
  readonly users: readonly IGitlabUser[];
  readonly params: Readonly<Record<string, string | undefined>>;
  readonly query: URLSearchParams;
  readonly request: IRecordedGitlabRequest;
}

/** What a route answers. */
export interface IGitlabReply {
  readonly status: number;
  readonly body: object;
}

/** One served route: a method and a pattern over the whole request path. */
export interface IGitlabRoute {
  readonly method: string;
  /** Matches the path; a `project` group holds the percent-encoded project path. */
  readonly pattern: RegExp;
  readonly handle: (call: IGitlabCall) => IGitlabReply;
}

/** The running scripted GitLab API. */
export interface IScriptedGitlabApi {
  /** `http://127.0.0.1:{port}`; the adapter's base URL is this plus `/api/v4`. */
  readonly origin: string;
  /** Adds a user the lookup can find, and returns it. */
  seedUser(username: string): IGitlabUser;
  /** Lists a project's merge requests, oldest first. */
  listMergeRequests(projectPath: string): readonly IGitlabMergeRequest[];
  /** Lists a merge request's notes, oldest first. */
  listNotes(projectPath: string, iid: number): readonly IGitlabNote[];
  /**
   * Seeds the files "List repository tree" lists at a ref; an unseeded ref answers `404`. The
   * recursive listing carries the files and their directories, as GitLab's does.
   */
  seedTree(projectPath: string, ref: string, paths: readonly string[]): void;
  /** Lists every request received, in order. */
  listRecordedRequests(): readonly IRecordedGitlabRequest[];
  /** Queues an error answer for the next request with this method and path. */
  scriptFailure(failure: IScriptedGitlabFailure): void;
  /** Closes the server; throws when any request reached no route. */
  stop(): Promise<void>;
}
