/**
 * The parts of GitLab's answers the adapter reads, named as its REST documentation names them
 * (https://docs.gitlab.com/api/merge_requests/, /notes/ and /users/, retrieved 2026-11-14).
 */

/** A user, as `GET /users?username=` answers and as a merge request lists its reviewers. */
export interface IGitlabUserPayload {
  /** The user's identifier. */
  readonly id: number;
  /** The user name. */
  readonly username: string;
}

/** A merge request, as list, get, create and update answer. */
export interface IGitlabMergeRequestPayload {
  /** The identifier within the project; the one the routes take. */
  readonly iid: number;
  /** The page a person opens. */
  readonly web_url: string;
  /** The branch brought in. */
  readonly source_branch: string;
  /** The branch merged into. */
  readonly target_branch: string;
  /** The title. */
  readonly title: string;
  /** The description; documented as a string, read as `null` when empty (UNCONFIRMED). */
  readonly description: string | null;
  /** `opened`, `closed`, `merged` or `locked`; a locked request is read as closed (UNCONFIRMED). */
  readonly state: string;
  /** The commit the source branch points at (`sha`; UNCONFIRMED against a closed or merged request). */
  readonly sha: string;
  /** The reviewers, as user objects. */
  readonly reviewers: readonly IGitlabUserPayload[];
  /** When the merge request was opened, an ISO 8601 time. */
  readonly created_at: string;
}

/** A merge request note, as list, create and modify answer. */
export interface IGitlabNotePayload {
  /** The note's identifier. */
  readonly id: number;
  /** The text. */
  readonly body: string;
}

/** One entry of a repository tree, as "List repository tree" answers. */
export interface IGitlabTreeEntryPayload {
  /** The full path of the entry. */
  readonly path: string;
  /** `blob` for a file, `tree` for a directory (the page's examples; other values are not listed). */
  readonly type: string;
}

/** The error body GitLab sends with a failed request; the documented example is `{ "message": ... }`. */
export interface IGitlabErrorPayload {
  /** What went wrong. */
  readonly message?: string;
}
