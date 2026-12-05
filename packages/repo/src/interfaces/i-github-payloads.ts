/**
 * The parts of GitHub's answers the adapter reads, named as the pinned OpenAPI description
 * (`github/rest-api-description` at `e4d3628f`) names them.
 */

/** A branch of a pull request (`pull-request`.`head` and `.base`). */
export interface IGithubPullBranchPayload {
  /** The branch name. */
  readonly ref: string;
  /** The commit the branch points at. */
  readonly sha: string;
}

/**
 * A user (`simple-user`, `nullable-simple-user`), as a pull request lists its requested reviewers
 * and a comment names its author.
 */
export interface IGithubUserPayload {
  /** The user name. */
  readonly login: string;
  /** The account's kind, such as `User` or `Bot`. */
  readonly type: string;
}

/** A pull request, as `pulls/list`, `pulls/create` and `pulls/update` answer. */
export interface IGithubPullPayload {
  /** The number shared with issues. */
  readonly number: number;
  /** The page a person opens. */
  readonly html_url: string;
  /** The title. */
  readonly title: string;
  /** The description, or `null` when none was given. */
  readonly body: string | null;
  /** The branch brought in. */
  readonly head: IGithubPullBranchPayload;
  /** The branch merged into. */
  readonly base: IGithubPullBranchPayload;
  /** The users asked to review; optional in both `pull-request` and `pull-request-simple`. */
  readonly requested_reviewers?: readonly IGithubUserPayload[];
  /** `open` or `closed`; a merged pull request is `closed` with `merged_at` set. */
  readonly state: string;
  /** When the pull request was merged, or `null`. */
  readonly merged_at: string | null;
  /** The commit its merge made on the base branch once merged (required, nullable). */
  readonly merge_commit_sha: string | null;
  /** When the pull request was opened, an ISO 8601 time (required in `pull-request` and `pull-request-simple`). */
  readonly created_at: string;
}

/** An issue comment, as `issues/list-comments`, `issues/create-comment` and `issues/update-comment` answer. */
export interface IGithubCommentPayload {
  /** The comment's identifier. */
  readonly id: number;
  /** The text, or `undefined` when GitHub sends none. */
  readonly body?: string;
  /** Who wrote it (`issue-comment`.`user`, required, nullable). */
  readonly user: IGithubUserPayload | null;
}

/** A file attached to a release, as GitHub returns it inside the release. */
export interface IGithubReleaseAssetPayload {
  /** The file name. */
  readonly name: string;
}

/** A release, as `repos/get-release-by-tag` and `repos/create-release` answer. */
export interface IGithubReleasePayload {
  /** The release's identifier. */
  readonly id: number;
  /** The tag. */
  readonly tag_name: string;
  /** The title, or `null`. */
  readonly name: string | null;
  /** The notes, or `null`. */
  readonly body?: string | null;
  /** Whether it is a prerelease. */
  readonly prerelease: boolean;
  /** The page a person opens. */
  readonly html_url: string;
  /** The files attached to the release. */
  readonly assets?: readonly IGithubReleaseAssetPayload[];
}

/** The error body GitHub sends with a failed request. */
export interface IGithubErrorPayload {
  /** What went wrong. */
  readonly message?: string;
}

/** One entry of a tree, as `git/get-tree` lists it (schema `git-tree`, `tree[]`). */
export interface IGithubTreeEntryPayload {
  /** The path from the tree's root. */
  readonly path: string;
  /** `blob` for a file, `tree` for a directory, `commit` for a submodule. */
  readonly type: string;
}

/** A tree, as `git/get-tree` answers (schema `git-tree`). */
export interface IGithubTreePayload {
  /** Whether the entries exceeded GitHub's limit, so the list is cut. */
  readonly truncated: boolean;
  /** The entries. */
  readonly tree: readonly IGithubTreeEntryPayload[];
}
