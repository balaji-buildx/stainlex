import { ReviewRequestState } from '../enums/review-request-state.enum.js';
import {
  gitlabMergeRequestsPageSize,
  gitlabNotesPageSize,
  gitlabTreePageSize,
} from '../constants/gitlab-api.constant.js';
import { ForgeReviewerNotFoundException } from '../exceptions/forge-reviewer-not-found.exception.js';
import type { IGitlabHostSettings } from '../interfaces/i-gitlab-host-settings.js';
import type {
  IGitlabMergeRequestPayload,
  IGitlabNotePayload,
  IGitlabTreeEntryPayload,
  IGitlabUserPayload,
} from '../interfaces/i-gitlab-payloads.js';
import type { IReviewComment } from '../interfaces/i-review-comment.js';
import type { IReviewRequest } from '../interfaces/i-review-request.js';
import type { IReviewRequestDraft } from '../interfaces/i-review-request-draft.js';
import type { IRepositoryTreeHost } from '../ports/repository-tree-host.port.js';
import type { IReviewRequestHost } from '../ports/review-request-host.port.js';
import { GitlabApiClient } from './gitlab-api-client.service.js';

/**
 * The `IReviewRequestHost` for GitLab (F40): merge requests, their one marked note and reviewers,
 * over the REST API.
 *
 * @remarks
 * Routes and attributes follow GitLab's documentation, each method naming its page (retrieved
 * 2026-11-14). The review request's id is the merge request's `iid`. The one note is found by a
 * hidden marker line at the top of its body and updated in place. Whether GitLab's renderer hides
 * the HTML comment is UNCONFIRMED; the stored body keeps it either way. GitLab may strip quick actions (a leading `/word`)
 * from a stored note body (UNCONFIRMED); the marker line comes first, so lookup is unaffected. No method moves, forces or
 * deletes a branch. Releases are not part of this host: GitLab publishes through its own CI.
 */
export class GitlabReviewRequestHost implements IReviewRequestHost, IRepositoryTreeHost {
  private readonly client: GitlabApiClient;

  private readonly projectRoute: string;

  /**
   * @param settings - the project, the token sources and, for tests, the API base URL.
   */
  constructor(settings: IGitlabHostSettings) {
    this.client = new GitlabApiClient(settings);
    this.projectRoute = `/projects/${encodeURIComponent(settings.projectPath)}`;
  }

  /**
   * Finds the open merge request from one branch into another
   * (https://docs.gitlab.com/api/merge_requests/, "List project merge requests").
   *
   * @inheritdoc
   */
  async findReviewRequest(head: string, base: string): Promise<IReviewRequest | null> {
    const [request] = await this.listMergeRequests('opened', head, base, 1);
    return request === undefined ? null : toReviewRequest(request);
  }

  /**
   * Lists the merge requests from one branch in every state
   * (https://docs.gitlab.com/api/merge_requests/, "List project merge requests", `state=all`).
   *
   * @inheritdoc
   */
  async listReviewRequests(head: string): Promise<readonly IReviewRequest[]> {
    const requests = await this.listMergeRequests(
      'all',
      head,
      undefined,
      gitlabMergeRequestsPageSize,
    );
    return requests.map(toReviewRequest);
  }

  private listMergeRequests(
    state: 'opened' | 'all',
    head: string,
    base: string | undefined,
    pageSize: number,
  ): Promise<IGitlabMergeRequestPayload[]> {
    const query = new URLSearchParams({
      state,
      source_branch: head,
      per_page: String(pageSize),
    });
    if (base !== undefined) {
      query.set('target_branch', base);
    }
    return this.client.request<IGitlabMergeRequestPayload[]>({
      method: 'GET',
      route: `${this.projectRoute}/merge_requests?${query.toString()}`,
    });
  }

  /**
   * Opens a merge request ("Create MR").
   *
   * @inheritdoc
   */
  async openReviewRequest(draft: IReviewRequestDraft): Promise<IReviewRequest> {
    const request = await this.client.request<IGitlabMergeRequestPayload>({
      method: 'POST',
      route: `${this.projectRoute}/merge_requests`,
      body: {
        source_branch: draft.head,
        target_branch: draft.base,
        title: draft.title,
        description: draft.body,
      },
    });
    return toReviewRequest(request);
  }

  /**
   * Replaces a merge request's title and description ("Update MR").
   *
   * @inheritdoc
   */
  async updateReviewRequest(id: string, draft: IReviewRequestDraft): Promise<IReviewRequest> {
    const request = await this.client.request<IGitlabMergeRequestPayload>({
      method: 'PUT',
      route: `${this.projectRoute}/merge_requests/${id}`,
      body: { title: draft.title, description: draft.body },
    });
    return toReviewRequest(request);
  }

  /**
   * Closes a merge request without merging it (https://docs.gitlab.com/api/merge_requests/,
   * "Update a merge request", `state_event: close`; retrieved 2026-11-22).
   *
   * @inheritdoc
   */
  async closeReviewRequest(id: string): Promise<IReviewRequest> {
    const request = await this.client.request<IGitlabMergeRequestPayload>({
      method: 'PUT',
      route: `${this.projectRoute}/merge_requests/${id}`,
      body: { state_event: 'close' },
    });
    return toReviewRequest(request);
  }

  /**
   * Adds reviewers to a merge request: resolves each user name to an id
   * (https://docs.gitlab.com/api/users/, `GET /users?username=`), then sets the merge request's
   * reviewers to those already there plus the new ones, because `reviewer_ids` is taken to replace (the
   * docs say only that `0` or an empty value unsets all, which implies it; UNCONFIRMED).
   *
   * @inheritdoc
   * @throws ForgeReviewerNotFoundException when a user name matches no account.
   */
  async requestReviewers(id: string, reviewers: readonly string[]): Promise<void> {
    if (reviewers.length === 0) {
      return;
    }
    const mergeRequestRoute = `${this.projectRoute}/merge_requests/${id}`;
    const [current, added] = await Promise.all([
      this.client.request<IGitlabMergeRequestPayload>({ method: 'GET', route: mergeRequestRoute }),
      Promise.all(reviewers.map((username) => this.resolveUser(username))),
    ]);
    const reviewerIds = new Set([...current.reviewers, ...added].map((user) => user.id));
    await this.client.request<IGitlabMergeRequestPayload>({
      method: 'PUT',
      route: mergeRequestRoute,
      body: { reviewer_ids: [...reviewerIds] },
    });
  }

  /**
   * Creates the marked note, or replaces its body in place
   * (https://docs.gitlab.com/api/notes/, merge request notes: list, create, modify).
   *
   * @inheritdoc
   */
  async upsertComment(id: string, marker: string, body: string): Promise<IReviewComment> {
    const notesRoute = `${this.projectRoute}/merge_requests/${id}/notes`;
    const markedBody = `${markerLine(marker)}\n${body}`;
    const existing = await this.findMarkedNote(notesRoute, marker);
    const note = await this.client.request<IGitlabNotePayload>(
      existing === null
        ? { method: 'POST', route: notesRoute, body: { body: markedBody } }
        : {
            method: 'PUT',
            route: `${notesRoute}/${String(existing.id)}`,
            body: { body: markedBody },
          },
    );
    return { id: String(note.id), marker, body };
  }

  /**
   * Reads the marked note back as it stands now (https://docs.gitlab.com/api/notes/, merge request
   * notes: list).
   *
   * @inheritdoc
   */
  async findComment(id: string, marker: string): Promise<IReviewComment | null> {
    const notesRoute = `${this.projectRoute}/merge_requests/${id}/notes`;
    const found = await this.findMarkedNote(notesRoute, marker);
    if (found === null) {
      return null;
    }
    const body = found.body.slice(markerLine(marker).length).replace(/^\r?\n/, '');
    return { id: String(found.id), marker, body };
  }

  /**
   * Lists every file at a revision, a page at a time (https://docs.gitlab.com/api/repositories/,
   * "List repository tree", `recursive=true`; retrieved 2026-12-05). Directories (`tree`) are left
   * out. The page names `ref` as a branch or tag; that a commit SHA is accepted is UNCONFIRMED.
   *
   * @inheritdoc
   */
  async listFiles(revision: string): Promise<readonly string[]> {
    const paths: string[] = [];
    for (let page = 1; ; page += 1) {
      const query = new URLSearchParams({
        ref: revision,
        recursive: 'true',
        per_page: String(gitlabTreePageSize),
        page: String(page),
      });
      const entries = await this.client.request<IGitlabTreeEntryPayload[]>({
        method: 'GET',
        route: `${this.projectRoute}/repository/tree?${query.toString()}`,
      });
      paths.push(...entries.filter((entry) => entry.type === 'blob').map((entry) => entry.path));
      if (entries.length < gitlabTreePageSize) {
        return paths;
      }
    }
  }

  /**
   * Looks up one user by name.
   *
   * @param username - the user name.
   * @returns the account.
   * @throws ForgeReviewerNotFoundException when no account has that name.
   */
  private async resolveUser(username: string): Promise<IGitlabUserPayload> {
    const users = await this.client.request<IGitlabUserPayload[]>({
      method: 'GET',
      route: `/users?username=${encodeURIComponent(username)}`,
    });
    const [user] = users;
    if (user === undefined) {
      throw new ForgeReviewerNotFoundException('GitLab', username);
    }
    return user;
  }

  /**
   * Walks a merge request's notes, a page at a time and oldest first, to the one whose body opens
   * with the marker line.
   *
   * @param notesRoute - the route of the merge request's notes.
   * @param marker - the marker text.
   * @returns the note, or `null` when there is none.
   */
  private async findMarkedNote(
    notesRoute: string,
    marker: string,
  ): Promise<IGitlabNotePayload | null> {
    const line = markerLine(marker);
    const pageSize = String(gitlabNotesPageSize);
    for (let page = 1; ; page += 1) {
      const notes = await this.client.request<IGitlabNotePayload[]>({
        method: 'GET',
        route: `${notesRoute}?sort=asc&order_by=created_at&per_page=${pageSize}&page=${String(page)}`,
      });
      const found = notes.find((note) => note.body.startsWith(line));
      if (found !== undefined) {
        return found;
      }
      if (notes.length < gitlabNotesPageSize) {
        return null;
      }
    }
  }
}

/**
 * Writes the hidden line that names a note across calls.
 *
 * @param marker - the marker text.
 * @returns an HTML comment.
 */
function markerLine(marker: string): string {
  return `<!-- ${marker} -->`;
}

/**
 * Reads a merge request's state: `merged` is merged, `opened` is open, anything else is closed.
 *
 * @param state - the payload's `state`.
 * @returns the state.
 */
function toMergeRequestState(state: string): ReviewRequestState {
  if (state === 'opened') {
    return ReviewRequestState.open;
  }
  return state === 'merged' ? ReviewRequestState.merged : ReviewRequestState.closed;
}

/**
 * Maps a merge request payload to a review request.
 *
 * @param request - the payload.
 * @returns the request.
 */
function toReviewRequest(request: IGitlabMergeRequestPayload): IReviewRequest {
  return {
    id: String(request.iid),
    url: request.web_url,
    head: request.source_branch,
    base: request.target_branch,
    title: request.title,
    body: request.description ?? '',
    reviewers: request.reviewers.map((user) => user.username),
    state: toMergeRequestState(request.state),
    headCommit: request.sha,
    createdAt: new Date(request.created_at),
  };
}
