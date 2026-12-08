/**
 * The JSON bodies the adapter sends, with the attribute names of GitLab's merge request and notes
 * API (https://docs.gitlab.com/api/merge_requests/ and https://docs.gitlab.com/api/notes/,
 * retrieved 2026-11-14).
 */

/** The body of a merge request's create and update; each call sends the attributes it needs. */
export interface IGitlabMergeRequestWriteBody {
  /** The title. */
  readonly title?: string;
  /** The description. */
  readonly description?: string;
  /** The branch to bring in; sent on create only. */
  readonly source_branch?: string;
  /** The branch to merge into; sent on create only. */
  readonly target_branch?: string;
  /** The user ids to set as reviewers; sent when asking for reviewers. */
  readonly reviewer_ids?: readonly number[];
  /** The new state, by event: `close`; sent when closing (retrieved 2026-11-22). */
  readonly state_event?: 'close';
}

/** The body of a merge request note's create and modify. */
export interface IGitlabNoteWriteBody {
  /** The note's text. */
  readonly body: string;
}

/** Any body the adapter sends. */
export type IGitlabRequestBody = IGitlabMergeRequestWriteBody | IGitlabNoteWriteBody;
