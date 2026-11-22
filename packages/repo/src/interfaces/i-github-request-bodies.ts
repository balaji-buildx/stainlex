/**
 * The JSON bodies the adapter sends, with the field names of the pinned OpenAPI description
 * (`github/rest-api-description` at `e4d3628f`).
 */

/** The body of `pulls/create` (all fields) and `pulls/update` (`title` and `body`). */
export interface IGithubPullWriteBody {
  /** The title. */
  readonly title: string;
  /** The description. */
  readonly body: string;
  /** The branch to bring in; sent on create only. */
  readonly head?: string;
  /** The branch to merge into; sent on create only. */
  readonly base?: string;
}

/** The body of `issues/create-comment` and `issues/update-comment`. */
export interface IGithubCommentWriteBody {
  /** The comment's text. */
  readonly body: string;
}

/** The body of `repos/create-release`. */
export interface IGithubReleaseWriteBody {
  /** The tag. */
  readonly tag_name: string;
  /** The title. */
  readonly name: string;
  /** The notes. */
  readonly body: string;
  /** Whether it is a prerelease. */
  readonly prerelease: boolean;
}

/** The body of `pulls/update` that closes a pull request. */
export interface IGithubPullStateWriteBody {
  /** The new state: `closed`. */
  readonly state: 'closed';
}

/** The body of `pulls/request-reviewers`. */
export interface IGithubReviewersWriteBody {
  /** The user logins to ask. */
  readonly reviewers: readonly string[];
}

/** Any body the adapter sends. */
export type IGithubRequestBody =
  | IGithubPullWriteBody
  | IGithubPullStateWriteBody
  | IGithubCommentWriteBody
  | IGithubReleaseWriteBody
  | IGithubReviewersWriteBody;
