/**
 * The shapes the scripted GitHub API serves and records.
 *
 * Every response shape is a deliberately small subset of GitHub's public REST API, written from the
 * documentation pages cited on `test/support/scripted-github-api.mts`. No page of that API is in the wiki
 * evidence yet and nothing was fetched for this task, so each field's presence is UNCONFIRMED until the
 * adapter task (568) or an evidence task pins it.
 */

/** A branch reference on a pull request, as `head` and `base` carry it. */
export interface IGithubPullBranch {
  /** The branch name. */
  readonly ref: string;
  /** `owner:ref`, the form the list endpoint's `head` filter takes. */
  readonly label: string;
}

/** A user a review was requested from. */
export interface IGithubRequestedUser {
  /** The user's login. */
  readonly login: string;
}

/** A team a review was requested from. */
export interface IGithubRequestedTeam {
  /** The team's slug. */
  readonly slug: string;
}

/** A pull request. */
export interface IGithubPull {
  /** The number shared with issues, which is also the issue-comments endpoint's number. */
  readonly number: number;
  /** `open` or `closed`. */
  state: string;
  /** The title. */
  title: string;
  /** The description, or `null` when none was given. */
  body: string | null;
  /** Whether it is a draft. */
  readonly draft: boolean;
  /** The branch the changes come from. */
  readonly head: IGithubPullBranch;
  /** The branch they merge into. */
  base: IGithubPullBranch;
  /** The page a person opens. */
  readonly html_url: string;
  /** The users a review is requested from. */
  readonly requested_reviewers: IGithubRequestedUser[];
  /** The teams a review is requested from. */
  readonly requested_teams: IGithubRequestedTeam[];
}

/** A comment on an issue or pull request. */
export interface IGithubIssueComment {
  /** The comment's id, unique within its repository. */
  readonly id: number;
  /** The comment text. */
  body: string;
}

/** A file attached to a release. */
export interface IGithubReleaseAsset {
  /** The asset's id. */
  readonly id: number;
  /** The file name the upload gave. */
  readonly name: string;
  /** The `Content-Type` the upload gave. */
  readonly content_type: string;
  /** The uploaded byte count. */
  readonly size: number;
  /** `uploaded` once the bytes arrived. */
  readonly state: string;
  /** Where the asset is downloaded from. */
  readonly browser_download_url: string;
}

/** A release. */
export interface IGithubRelease {
  /** The release's id. */
  readonly id: number;
  /** The tag the release is on. */
  readonly tag_name: string;
  /** The release title, or `null`. */
  readonly name: string | null;
  /** The release notes, or `null`. */
  readonly body: string | null;
  /** Whether it is unpublished. */
  readonly draft: boolean;
  /** Whether it is marked a pre-release. */
  readonly prerelease: boolean;
  /** The branch or commit the tag is created from when it does not exist yet. */
  readonly target_commitish: string;
  /** The page a person opens. */
  readonly html_url: string;
  /** A URI template; the fake serves uploads on its own origin. */
  readonly upload_url: string;
  /** The assets uploaded so far. */
  readonly assets: IGithubReleaseAsset[];
}

/** One field-level problem inside a 422 answer. */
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

/** The body of every error answer. */
export interface IGithubErrorBody {
  /** The one-line reason. */
  readonly message: string;
  /** The field-level problems of a 422. */
  readonly errors?: readonly IGithubValidationError[];
}

/** Everything the fake can answer with. */
export type IGithubResponseBody =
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
  /** The repository's pull requests, as the fake holds them. */
  listPulls(owner: string, repo: string): readonly IGithubPull[];
  /** The comments on one issue or pull request. */
  listComments(owner: string, repo: string, issueNumber: number): readonly IGithubIssueComment[];
  /** The repository's releases. */
  listReleases(owner: string, repo: string): readonly IGithubRelease[];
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
  /** The next id for a comment, release or asset in this repository. */
  nextObjectId: number;
  /** The pull requests. */
  readonly pulls: IGithubPull[];
  /** Comments, keyed by the issue or pull request number. */
  readonly commentsByNumber: Map<number, IGithubIssueComment[]>;
  /** The releases. */
  readonly releases: IGithubRelease[];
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
  /** The route's captured path parameters. */
  readonly params: Readonly<Record<string, string>>;
  /** The query. */
  readonly query: URLSearchParams;
  /** The recorded request, with its body. */
  readonly request: IRecordedGithubRequest;
}

/** One route of the fake, below `/repos/{owner}/{repo}`. */
export interface IGithubRoute {
  /** The upper-cased method. */
  readonly method: string;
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

/** A pull request create body once `title`, `head` and `base` are known to be present. */
export interface IGithubPullCreateBody extends IGithubPullWriteBody {
  readonly title: string;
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

/** A release create body once `tag_name` is known to be present. */
export interface IGithubReleaseTaggedBody extends IGithubReleaseCreateBody {
  readonly tag_name: string;
}

/** The JSON body of a requested-reviewers call. */
export interface IGithubReviewersBody {
  readonly reviewers?: readonly string[];
  readonly team_reviewers?: readonly string[];
}
