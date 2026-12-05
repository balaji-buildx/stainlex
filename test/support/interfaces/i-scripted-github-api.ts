/**
 * The shapes the scripted GitHub API serves and records.
 *
 * Every response shape is a subset-plus of the schemas in GitHub's OpenAPI description, pinned by
 * `test/reference/github-rest-api-description-e4d3628f/reference.json` (commit `e4d3628f`, retrieved
 * 2026-11-12). `scripted-github-api.spec.ts` checks the served payloads against it, so field names and
 * types here follow it exactly; the fields are those the schemas mark as required.
 */

import type { IJsonValue } from './i-openapi-document.js';
import type { IGithubTree, IGithubTreeSeed } from './i-scripted-github-tree.js';

/** A `{ href }` link object, as `_links` carries. */
export interface IGithubLink {
  /** The URL. */
  readonly href: string;
}

/** The `_links` of a pull request. */
export interface IGithubPullLinks {
  /** The comments on the pull request's issue. */
  readonly comments: IGithubLink;
  /** The commits. */
  readonly commits: IGithubLink;
  /** The commit statuses. */
  readonly statuses: IGithubLink;
  /** The page a person opens. */
  readonly html: IGithubLink;
  /** The pull request's issue. */
  readonly issue: IGithubLink;
  /** The review comments. */
  readonly review_comments: IGithubLink;
  /** One review comment, as a URI template. */
  readonly review_comment: IGithubLink;
  /** The pull request itself. */
  readonly self: IGithubLink;
}

/** A user (schema `simple-user`), with the fields it requires. */
export interface IGithubUser {
  readonly login: string;
  readonly id: number;
  readonly node_id: string;
  readonly avatar_url: string;
  readonly gravatar_id: string | null;
  readonly url: string;
  readonly html_url: string;
  readonly followers_url: string;
  readonly following_url: string;
  readonly gists_url: string;
  readonly starred_url: string;
  readonly subscriptions_url: string;
  readonly organizations_url: string;
  readonly repos_url: string;
  readonly events_url: string;
  readonly received_events_url: string;
  readonly type: string;
  readonly site_admin: boolean;
}

/** A team (schema `team-simple`), with the fields it requires. */
export interface IGithubTeam {
  readonly id: number;
  readonly node_id: string;
  readonly url: string;
  readonly members_url: string;
  readonly name: string;
  readonly description: string | null;
  readonly permission: string;
  readonly html_url: string;
  readonly repositories_url: string;
  readonly slug: string;
  readonly parent: null;
  readonly type: string;
}

/**
 * A branch reference on a pull request, as `head` and `base` carry it.
 *
 * @remarks
 * DEPARTURE: the schema requires `repo` to be a full repository object (about ninety required fields).
 * The fake serves `null`, so the spec exempts exactly `head.repo` and `base.repo`.
 */
export interface IGithubPullBranch {
  /** `owner:ref`, the form the list endpoint's `head` filter takes. */
  readonly label: string;
  /** The branch name. */
  readonly ref: string;
  /** Always `null`; see the departure above. */
  readonly repo: null;
  /** A fixed all-zero commit id. */
  readonly sha: string;
  /** The branch owner. */
  readonly user: IGithubUser;
}

/** A pull request (schema `pull-request`), with every field the create and update answers require. */
export interface IGithubPull {
  readonly url: string;
  readonly id: number;
  readonly node_id: string;
  readonly html_url: string;
  readonly diff_url: string;
  readonly patch_url: string;
  readonly issue_url: string;
  readonly commits_url: string;
  readonly review_comments_url: string;
  readonly review_comment_url: string;
  readonly comments_url: string;
  readonly statuses_url: string;
  /** The number shared with issues, which is also the issue-comments endpoints' number. */
  readonly number: number;
  /** `open` or `closed`. */
  state: string;
  readonly locked: boolean;
  title: string;
  readonly user: IGithubUser;
  /** The description, or `null` when none was given. */
  body: string | null;
  readonly labels: readonly string[];
  readonly milestone: null;
  readonly active_lock_reason: null;
  readonly created_at: string;
  readonly updated_at: string;
  /** When it was closed, or `null` while open. */
  closed_at: string | null;
  /** When it was merged, or `null`. */
  merged_at: string | null;
  /** The commit the merge made on the base branch, or `null` until it merged. */
  merge_commit_sha: string | null;
  readonly assignee: null;
  readonly assignees: readonly IGithubUser[];
  readonly requested_reviewers: IGithubUser[];
  readonly requested_teams: IGithubTeam[];
  head: IGithubPullBranch;
  base: IGithubPullBranch;
  readonly _links: IGithubPullLinks;
  readonly author_association: string;
  readonly auto_merge: null;
  readonly draft: boolean;
  merged: boolean;
  readonly mergeable: null;
  readonly rebaseable: null;
  readonly mergeable_state: string;
  readonly merged_by: null;
  readonly comments: number;
  readonly review_comments: number;
  readonly maintainer_can_modify: boolean;
  readonly commits: number;
  readonly additions: number;
  readonly deletions: number;
  readonly changed_files: number;
}

/** An issue comment (schema `issue-comment`), with the fields it requires. */
export interface IGithubIssueComment {
  /** The comment's id, unique within its repository. */
  readonly id: number;
  readonly node_id: string;
  readonly url: string;
  /** The comment text. */
  body: string;
  readonly html_url: string;
  readonly issue_url: string;
  readonly user: IGithubUser;
  readonly created_at: string;
  readonly updated_at: string;
}

/** A file attached to a release (schema `release-asset`), with the fields it requires. */
export interface IGithubReleaseAsset {
  readonly id: number;
  readonly node_id: string;
  readonly url: string;
  /** The file name the upload gave. */
  readonly name: string;
  readonly label: string | null;
  /** The `Content-Type` the upload gave. */
  readonly content_type: string;
  /** The uploaded byte count. */
  readonly size: number;
  readonly digest: string | null;
  /** `uploaded` once the bytes arrived. */
  readonly state: string;
  readonly download_count: number;
  readonly uploader: IGithubUser | null;
  readonly browser_download_url: string;
  readonly created_at: string;
  readonly updated_at: string;
}

/** What an asset upload carries: the file's name, content type and size. */
export interface IGithubAssetUpload {
  readonly name: string;
  readonly contentType: string;
  readonly size: number;
}

/** A release (schema `release`), with the fields it requires. */
export interface IGithubRelease {
  readonly id: number;
  readonly node_id: string;
  readonly url: string;
  readonly html_url: string;
  readonly assets_url: string;
  /** A URI template; the fake serves uploads on its own origin. */
  readonly upload_url: string;
  readonly tarball_url: string | null;
  readonly zipball_url: string | null;
  /** The tag the release is on. */
  readonly tag_name: string;
  /** The branch or commit the tag is created from when it does not exist yet. */
  readonly target_commitish: string;
  /** The release title, or `null`. */
  readonly name: string | null;
  /** The release notes, or `null`. */
  readonly body: string | null;
  /** Whether it is unpublished. */
  readonly draft: boolean;
  /** Whether it is marked a pre-release. */
  readonly prerelease: boolean;
  readonly created_at: string;
  readonly published_at: string | null;
  readonly author: IGithubUser;
  /** The assets uploaded so far. */
  readonly assets: IGithubReleaseAsset[];
}

/** One field-level problem inside a 422 answer (schema `validation-error`). */
export interface IGithubValidationError {
  /** The kind of object the problem is on. */
  readonly resource: string;
  /** The reason code, such as `missing_field`, `already_exists` or `custom`. */
  readonly code: string;
  /** The offending field, when there is one. */
  readonly field?: string;
  /** A sentence, for the `custom` code. */
  readonly message?: string;
}

/** The body of every error answer (schemas `basic-error` and `validation-error`). */
export interface IGithubErrorBody {
  /** The one-line reason. */
  readonly message: string;
  /** Where the error is documented; the fake serves a fixed pointer, never a copied page. */
  readonly documentation_url: string;
  /** The field-level problems of a 422. */
  readonly errors?: readonly IGithubValidationError[];
}

/** Everything the fake can answer with. */
export type IGithubResponseBody =
  | IGithubTree
  | IGithubPull
  | IGithubIssueComment
  | ReadonlyArray<IGithubPull | IGithubIssueComment>
  | IGithubRelease
  | IGithubReleaseAsset
  | IGithubErrorBody;

/** One answer: its status and body, plus the headers that are not the content type. */
export interface IGithubReply {
  /** The HTTP status. */
  readonly status: number;
  /** The JSON body. */
  readonly body: IGithubResponseBody;
  /** Extra headers, such as `link` on a list that has a next page. */
  readonly headers?: Readonly<Record<string, string>>;
}

/** One request the fake received, matched or not. */
export interface IRecordedGithubRequest {
  /** The upper-cased method. */
  readonly method: string;
  /** The pathname, without the query. */
  readonly path: string;
  /** The raw query string, without `?`. */
  readonly rawQuery: string;
  /** The headers, names lower-cased. */
  readonly headers: Readonly<Record<string, string>>;
  /** The body, decoded as UTF-8; empty when there was none. */
  readonly bodyText: string;
  /** The body's size in bytes. */
  readonly bodyBytes: number;
  /** Whether no route, and no scripted failure, answered it. */
  readonly isUnscripted: boolean;
}

/** A failure the next matching request is answered with, instead of the route's own answer. */
export interface IScriptedGithubFailure {
  /** The method to match, upper-cased. */
  readonly method: string;
  /** The exact pathname to match. */
  readonly path: string;
  /** The status to answer with. */
  readonly status: number;
  /** The `message` of the error body. */
  readonly message: string;
  /** The field-level problems, for a 422. */
  readonly errors?: readonly IGithubValidationError[];
}

/** A running scripted GitHub API. */
export interface IScriptedGithubApi {
  /** `http://127.0.0.1:<port>`, the base URL to hand the adapter under test. */
  readonly origin: string;
  /** Every request received so far, in arrival order. */
  listRecordedRequests(): readonly IRecordedGithubRequest[];
  /** Queues a failure for the next request that matches; failures for one route are used in order. */
  scriptFailure(failure: IScriptedGithubFailure): void;
  /**
   * Makes every open pull request's `head.sha` follow its branch, as GitHub's does: the resolver is
   * asked for the branch's tip before each request, so a closed or merged pull request keeps the
   * commit it had when it was last open. Without it every pull request serves the fixed all-zero id.
   */
  trackBranchTips(resolveTip: (branch: string) => string): void;
  /** The repository's pull requests, as the fake holds them. */
  listPulls(owner: string, repo: string): readonly IGithubPull[];
  /** The comments on one issue or pull request. */
  listComments(owner: string, repo: string, issueNumber: number): readonly IGithubIssueComment[];
  /** The repository's releases. */
  listReleases(owner: string, repo: string): readonly IGithubRelease[];
  /**
   * Makes a request whose `Authorization: Bearer <token>` names `token` act as `login`, as GitHub
   * attributes a write to the token's identity: a comment it creates has that author, typed `Bot`
   * for a login ending in `[bot]`. A request with any other token, or none, acts as the repository's
   * owner.
   */
  authenticateAs(token: string, login: string): void;
  /**
   * Merges an open pull request as a person would on the web: it becomes `closed`, `merged`, with
   * its merge time and the merge commit the caller names, which
   * `repos/list-pull-requests-associated-with-commit` then finds it by.
   */
  mergePull(owner: string, repo: string, pullNumber: number, mergeCommitSha: string): void;
  /**
   * Seeds the files `git/get-tree` lists at a revision (a commit SHA or a branch or tag name); a
   * revision not seeded answers `404`. The recursive listing carries the files and their
   * directories, as GitHub's does.
   */
  seedTree(owner: string, repo: string, revision: string, seed: IGithubTreeSeed): void;
  /**
   * Closes the server on every path, drops open connections, then fails loudly when any request
   * reached no route. Safe to call more than once.
   *
   * @throws Error naming each unscripted request.
   */
  stop(): Promise<void>;
}

/** What one repository holds. */
export interface IGithubRepoState {
  /** The next number for a pull request or an issue; both share one sequence. */
  nextNumber: number;
  /** The next id for a pull request, comment, release or asset in this repository. */
  nextObjectId: number;
  /** The pull requests. */
  readonly pulls: IGithubPull[];
  /** Comments, keyed by the issue or pull request number. */
  readonly commentsByNumber: Map<number, IGithubIssueComment[]>;
  /** The releases. */
  readonly releases: IGithubRelease[];
  /** The seeded trees, by revision. */
  readonly trees: Map<string, IGithubTreeSeed>;
}

/** A request routed to a handler, with its path parameters and body already split out. */
export interface IGithubCall {
  /** The fake's origin, for the URLs it writes into answers. */
  readonly origin: string;
  /** The repository's state. */
  readonly repoState: IGithubRepoState;
  /** The repository's owner. */
  readonly owner: string;
  /** The repository, as `owner/repo`. */
  readonly repoName: string;
  /** Who the request acts as: the login its token was mapped to, else the repository's owner. */
  readonly actorLogin: string;
  /** The route's captured path parameters, named as the description names them. */
  readonly params: Readonly<Record<string, string>>;
  /** The query. */
  readonly query: URLSearchParams;
  /** The recorded request, with its body. */
  readonly request: IRecordedGithubRequest;
}

/** One route of the fake, below `/repos/{owner}/{repo}`. */
export interface IGithubRoute {
  /** The OpenAPI `operationId` this route implements in the pinned description. */
  readonly operationId: string;
  /** The upper-cased method. */
  readonly method: string;
  /** The OpenAPI path template after `/repos/{owner}/{repo}`, for the spec's check. */
  readonly template: string;
  /** The query parameters the handler reads; the spec checks each against the description. */
  readonly readsQuery: readonly string[];
  /** The request-body fields the handler reads; the spec checks each against the description. */
  readonly readsBody: readonly string[];
  /** Matches the pathname after the repository; named groups are the path parameters. */
  readonly pattern: RegExp;
  /** Answers a matched request. */
  readonly handle: (call: IGithubCall) => IGithubReply;
}

/** The JSON body of a pull request create or update. Every field is optional until validated. */
export interface IGithubPullWriteBody {
  readonly title?: string;
  readonly body?: string;
  readonly head?: string;
  readonly base?: string;
  readonly draft?: boolean;
  readonly state?: string;
}

/** A pull request create body once `head` and `base`, the schema's required fields, are present. */
export interface IGithubPullCreateBody extends IGithubPullWriteBody {
  readonly head: string;
  readonly base: string;
}

/** The JSON body of an issue-comment create or update. */
export interface IGithubCommentWriteBody {
  readonly body?: string;
}

/** The JSON body of a release create. */
export interface IGithubReleaseCreateBody {
  readonly tag_name?: string;
  readonly name?: string;
  readonly body?: string;
  readonly draft?: boolean;
  readonly prerelease?: boolean;
  readonly target_commitish?: string;
}

/** A release create body once `tag_name`, the schema's required field, is present. */
export interface IGithubReleaseTaggedBody extends IGithubReleaseCreateBody {
  readonly tag_name: string;
}

/** The JSON body of a requested-reviewers call. */
export interface IGithubReviewersBody {
  readonly reviewers?: readonly string[];
  readonly team_reviewers?: readonly string[];
}

/** One answer the spec read back from the fake: its status, parsed JSON body and `Link` header. */
export interface IGithubAnswer {
  readonly status: number;
  readonly payload: IJsonValue;
  /** The `Link` header, or `null` when the answer has none. */
  readonly link: string | null;
}

/** One request the spec sends, and the status and operation it expects an answer for. */
export interface IGithubRequestCase {
  readonly operationId: string;
  /** The status expected back. */
  readonly status: number;
  readonly method: string;
  /** The path and query. */
  readonly path: string;
  /** The raw body, when there is one. */
  readonly text?: string;
  /** The `Content-Type`; `null` sends none, absent sends JSON. */
  readonly contentType?: string | null;
}

/** The ids of the comment and release the spec's failure cases act on. */
export interface IGithubSeedIds {
  readonly commentId: string;
  readonly releaseId: string;
}
