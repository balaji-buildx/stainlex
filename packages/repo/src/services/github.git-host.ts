import { ReviewRequestState } from '../enums/review-request-state.enum.js';
import { githubCommentsPageSize, githubPullsPageSize } from '../constants/github-api.constant.js';
import type { IGithubHostSettings } from '../interfaces/i-github-host-settings.js';
import type {
  IGithubCommentPayload,
  IGithubPullPayload,
  IGithubReleasePayload,
  IGithubTreePayload,
} from '../interfaces/i-github-payloads.js';
import type { IRelease } from '../interfaces/i-release.js';
import type { IReleaseAsset } from '../interfaces/i-release-asset.js';
import type { IReleaseDraft } from '../interfaces/i-release-draft.js';
import type { IReviewComment } from '../interfaces/i-review-comment.js';
import type { IReviewRequest } from '../interfaces/i-review-request.js';
import type { IReviewRequestDraft } from '../interfaces/i-review-request-draft.js';
import { RepositoryTreeTruncatedException } from '../exceptions/repository-tree-truncated.exception.js';
import type { IGitHost } from '../ports/git-host.port.js';
import type { IRepositoryTreeHost } from '../ports/repository-tree-host.port.js';
import { GithubApiClient } from './github-api-client.service.js';

/**
 * The `IGitHost` for GitHub (F37, F38, F40): pull requests, their one marked comment, reviewers,
 * releases and assets, over the REST API.
 *
 * @remarks
 * Every route and field follows the pinned OpenAPI description (`github/rest-api-description` at
 * `e4d3628f`); each method names its `operationId`. The one comment is found by a hidden marker
 * line at the top of its body and updated in place. No method moves, forces or deletes a branch.
 */
export class GithubGitHost implements IGitHost, IRepositoryTreeHost {
  private readonly client: GithubApiClient;

  /**
   * @param settings - the repository, the token sources and, for tests, the API origins.
   */
  constructor(private readonly settings: IGithubHostSettings) {
    this.client = new GithubApiClient(settings);
  }

  /**
   * Finds the open pull request from one branch into another (`pulls/list`).
   *
   * @inheritdoc
   */
  async findReviewRequest(head: string, base: string): Promise<IReviewRequest | null> {
    const [pull] = await this.listPulls('open', head, base, 1);
    return pull === undefined ? null : toReviewRequest(pull);
  }

  /**
   * Lists the pull requests from one branch in every state (`pulls/list`, `state=all`).
   *
   * @inheritdoc
   */
  async listReviewRequests(head: string): Promise<readonly IReviewRequest[]> {
    const pulls = await this.listPulls('all', head, undefined, githubPullsPageSize);
    return pulls.map(toReviewRequest);
  }

  /**
   * Lists the merged pull requests whose merge made a commit: those
   * `repos/list-pull-requests-associated-with-commit` associates with it (on the default branch,
   * the merged pull request that introduced it; pinned description `e4d3628f`) whose
   * `merge_commit_sha` is the commit. A pull request whose own branch commit this is, or whose head
   * is at it, is left out. GitHub-only: the action's push mode reads it to tell a merge from a
   * direct push.
   *
   * @param commit - the commit's full SHA.
   * @returns the pull requests, in GitHub's order; empty when no merge made the commit.
   * @remarks
   * What `merge_commit_sha` holds after a rebase merge, and how soon after a push GitHub associates
   * the commit with its pull request, are UNCONFIRMED.
   */
  async listReviewRequestsMergedAs(commit: string): Promise<readonly IReviewRequest[]> {
    const pulls = await this.client.request<IGithubPullPayload[]>({
      method: 'GET',
      route: `/commits/${encodeURIComponent(commit)}/pulls?per_page=${String(githubPullsPageSize)}`,
    });
    return pulls
      .filter((pull) => pull.merged_at !== null && pull.merge_commit_sha === commit)
      .map(toReviewRequest);
  }

  /**
   * Lists every file at a revision (`git/get-tree` with `recursive=1`; its `tree_sha` takes a SHA
   * or a branch or tag name). Directories (`tree`) and submodules (`commit`) are left out.
   *
   * @inheritdoc
   */
  async listFiles(revision: string): Promise<readonly string[]> {
    const tree = await this.client.request<IGithubTreePayload>({
      method: 'GET',
      route: `/git/trees/${encodeURIComponent(revision)}?recursive=1`,
    });
    if (tree.truncated) {
      throw new RepositoryTreeTruncatedException(revision);
    }
    return tree.tree.filter((entry) => entry.type === 'blob').map((entry) => entry.path);
  }

  private listPulls(
    state: 'open' | 'all',
    head: string,
    base: string | undefined,
    pageSize: number,
  ): Promise<IGithubPullPayload[]> {
    const query = new URLSearchParams({
      state,
      head: head.includes(':') ? head : `${this.settings.owner}:${head}`,
      per_page: String(pageSize),
    });
    if (base !== undefined) {
      query.set('base', base);
    }
    return this.client.request<IGithubPullPayload[]>({
      method: 'GET',
      route: `/pulls?${query.toString()}`,
    });
  }

  /**
   * Opens a pull request (`pulls/create`).
   *
   * @inheritdoc
   */
  async openReviewRequest(draft: IReviewRequestDraft): Promise<IReviewRequest> {
    const pull = await this.client.request<IGithubPullPayload>({
      method: 'POST',
      route: '/pulls',
      body: { title: draft.title, body: draft.body, head: draft.head, base: draft.base },
    });
    return toReviewRequest(pull);
  }

  /**
   * Replaces a pull request's title and body (`pulls/update`).
   *
   * @inheritdoc
   */
  async updateReviewRequest(id: string, draft: IReviewRequestDraft): Promise<IReviewRequest> {
    const pull = await this.client.request<IGithubPullPayload>({
      method: 'PATCH',
      route: `/pulls/${id}`,
      body: { title: draft.title, body: draft.body },
    });
    return toReviewRequest(pull);
  }

  /**
   * Closes a pull request without merging it (`pulls/update` with `state: closed`).
   *
   * @inheritdoc
   */
  async closeReviewRequest(id: string): Promise<IReviewRequest> {
    const pull = await this.client.request<IGithubPullPayload>({
      method: 'PATCH',
      route: `/pulls/${id}`,
      body: { state: 'closed' },
    });
    return toReviewRequest(pull);
  }

  /**
   * Asks users to review a pull request (`pulls/request-reviewers`).
   *
   * @inheritdoc
   */
  async requestReviewers(id: string, reviewers: readonly string[]): Promise<void> {
    await this.client.request<IGithubPullPayload>({
      method: 'POST',
      route: `/pulls/${id}/requested_reviewers`,
      body: { reviewers },
    });
  }

  /**
   * Creates the marked comment, or replaces its body in place (`issues/list-comments`,
   * `issues/create-comment`, `issues/update-comment`).
   *
   * @inheritdoc
   */
  async upsertComment(id: string, marker: string, body: string): Promise<IReviewComment> {
    const markedBody = `${markerLine(marker)}\n${body}`;
    const existing = await this.findMarkedComment(id, marker);
    const comment = await this.client.request<IGithubCommentPayload>(
      existing === null
        ? { method: 'POST', route: `/issues/${id}/comments`, body: { body: markedBody } }
        : {
            method: 'PATCH',
            route: `/issues/comments/${String(existing.id)}`,
            body: { body: markedBody },
          },
    );
    return { id: String(comment.id), marker, body };
  }

  /**
   * Reads back the comment a marker names, as it stands now, after any edit a person made on the
   * forge (`issues/list-comments`).
   *
   * @param id - the pull request's number.
   * @param marker - the text that names the comment, as `upsertComment` was given it.
   * @returns the comment, its body without the marker line `upsertComment` adds; or `null` when the
   *   pull request holds no comment with that marker.
   * @remarks
   * A web edit can save the body with CRLF line endings, so the marker line's own line break is
   * dropped in either form; the rest of the body is returned as GitHub holds it.
   */
  async findComment(id: string, marker: string): Promise<IReviewComment | null> {
    const found = await this.findMarkedComment(id, marker);
    if (found === null) {
      return null;
    }
    const body = (found.body ?? '').slice(markerLine(marker).length).replace(/^\r?\n/, '');
    return { id: String(found.id), marker, body };
  }

  /**
   * Finds a release by its tag (`repos/get-release-by-tag`).
   *
   * @inheritdoc
   */
  async findRelease(tag: string): Promise<IRelease | null> {
    const release = await this.client.requestOrNull<IGithubReleasePayload>({
      method: 'GET',
      route: `/releases/tags/${encodeURIComponent(tag)}`,
    });
    return release === null ? null : toRelease(release);
  }

  /**
   * Creates a release (`repos/create-release`).
   *
   * @inheritdoc
   */
  async createRelease(draft: IReleaseDraft): Promise<IRelease | null> {
    const release = await this.client.request<IGithubReleasePayload>({
      method: 'POST',
      route: '/releases',
      body: {
        tag_name: draft.tag,
        name: draft.name,
        body: draft.body,
        prerelease: draft.prerelease,
      },
    });
    return toRelease(release);
  }

  /**
   * Attaches a file to a release (`repos/upload-release-asset`).
   *
   * @inheritdoc
   */
  async uploadAsset(releaseId: string, asset: IReleaseAsset): Promise<void> {
    await this.client.uploadAsset({ releaseId, ...asset });
  }

  /**
   * Tells whether a comment's author may hold a marker: anyone, unless `markedCommentAuthor` names
   * the one login that may.
   *
   * @param comment - the comment.
   * @remarks The logins are compared case-insensitively, because GitHub logins are case-insensitive
   * (UNCONFIRMED, no pinned read), so `Release-Bot` names the account `release-bot`.
   */
  private isMarkedCommentAuthor(comment: IGithubCommentPayload): boolean {
    const author = this.settings.markedCommentAuthor;
    return author === undefined || comment.user?.login.toLowerCase() === author.toLowerCase();
  }

  /**
   * Walks a request's comments, a page at a time, to the one whose body opens with the marker line
   * and whose author may hold it (`isMarkedCommentAuthor`).
   *
   * @param id - the request's number.
   * @param marker - the marker text.
   * @returns the comment, or `null` when there is none.
   */
  private async findMarkedComment(
    id: string,
    marker: string,
  ): Promise<IGithubCommentPayload | null> {
    const line = markerLine(marker);
    for (let page = 1; ; page += 1) {
      const comments = await this.client.request<IGithubCommentPayload[]>({
        method: 'GET',
        route: `/issues/${id}/comments?per_page=${String(githubCommentsPageSize)}&page=${String(page)}`,
      });
      const found = comments.find(
        (comment) => comment.body?.startsWith(line) === true && this.isMarkedCommentAuthor(comment),
      );
      if (found !== undefined) {
        return found;
      }
      if (comments.length < githubCommentsPageSize) {
        return null;
      }
    }
  }
}

/**
 * Writes the hidden line that names a comment across calls.
 *
 * @param marker - the marker text.
 * @returns an HTML comment, which GitHub renders as nothing.
 */
function markerLine(marker: string): string {
  return `<!-- ${marker} -->`;
}

/**
 * Reads a pull request's state: `closed` with a merge time is `merged`.
 *
 * @param pull - the payload.
 * @returns the state.
 */
function toPullState(pull: IGithubPullPayload): ReviewRequestState {
  if (pull.state === 'open') {
    return ReviewRequestState.open;
  }
  return pull.merged_at === null ? ReviewRequestState.closed : ReviewRequestState.merged;
}

/**
 * Maps a pull request payload to a review request.
 *
 * @param pull - the payload.
 * @returns the request.
 */
function toReviewRequest(pull: IGithubPullPayload): IReviewRequest {
  return {
    id: String(pull.number),
    url: pull.html_url,
    head: pull.head.ref,
    base: pull.base.ref,
    title: pull.title,
    body: pull.body ?? '',
    reviewers: pull.requested_reviewers?.map((user) => user.login) ?? [],
    state: toPullState(pull),
    headCommit: pull.head.sha,
    createdAt: new Date(pull.created_at),
  };
}

/**
 * Maps a release payload to a release.
 *
 * @param release - the payload.
 * @returns the release.
 */
function toRelease(release: IGithubReleasePayload): IRelease {
  return {
    id: String(release.id),
    url: release.html_url,
    tag: release.tag_name,
    name: release.name ?? '',
    body: release.body ?? '',
    prerelease: release.prerelease,
    assetNames: (release.assets ?? []).map((asset) => asset.name),
  };
}
