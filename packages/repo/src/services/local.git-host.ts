import { ReviewRequestState } from '../enums/review-request-state.enum.js';
import { ReviewRequestNotFoundException } from '../exceptions/review-request-not-found.exception.js';
import type { IRelease } from '../interfaces/i-release.js';
import type { IReleaseAsset } from '../interfaces/i-release-asset.js';
import type { IReleaseDraft } from '../interfaces/i-release-draft.js';
import type { IReviewComment } from '../interfaces/i-review-comment.js';
import type { IReviewRequest } from '../interfaces/i-review-request.js';
import type { IReviewRequestDraft } from '../interfaces/i-review-request-draft.js';
import type { IGitHost } from '../ports/git-host.port.js';

/**
 * The `IGitHost` for a laptop with no forge (F37, M6 design 3.2): a review request is its two
 * branches plus a printed instruction for merging them by hand.
 *
 * @remarks
 * Nothing here touches git. The host only remembers, for the life of the object, the requests it
 * opened and their comments, so a second call finds the first and an upsert replaces in place.
 * Identifiers derive from the branch names and the marker, never from a clock or a random source
 * (P3). The release methods find nothing, create nothing, and say that no forge is configured.
 */
export class LocalGitHost implements IGitHost {
  /** The open requests, by identifier. */
  private readonly requests = new Map<string, IReviewRequest>();

  /** The comments of each request, by request identifier and then marker. */
  private readonly comments = new Map<string, Map<string, IReviewComment>>();

  /**
   * @param printLine - prints one line to the person running the build.
   */
  constructor(private readonly printLine: (line: string) => void) {}

  /** @inheritdoc */
  findReviewRequest(head: string, base: string): Promise<IReviewRequest | null> {
    const request = this.requests.get(requestId(head, base));
    return Promise.resolve(request?.state === ReviewRequestState.open ? request : null);
  }

  /** @inheritdoc */
  listReviewRequests(head: string): Promise<readonly IReviewRequest[]> {
    return Promise.resolve([...this.requests.values()].filter((request) => request.head === head));
  }

  /** @inheritdoc */
  openReviewRequest(draft: IReviewRequestDraft): Promise<IReviewRequest> {
    const request: IReviewRequest = {
      ...draft,
      id: requestId(draft.head, draft.base),
      url: null,
      reviewers: [],
      state: ReviewRequestState.open,
      headCommit: null,
      createdAt: null,
    };
    this.requests.set(request.id, request);
    this.printLine(`No forge is configured, so '${draft.title}' stays local.`);
    this.printLine(`Branches: ${draft.head} (to merge) into ${draft.base}.`);
    this.printLine(
      `To merge, check out ${draft.base}, run 'git merge ${draft.head}', resolve any conflicts, and commit.`,
    );
    this.printLine(draft.body);
    return Promise.resolve(request);
  }

  /** @inheritdoc */
  updateReviewRequest(id: string, draft: IReviewRequestDraft): Promise<IReviewRequest> {
    const current = this.requests.get(id);
    if (current === undefined) {
      return Promise.reject(new ReviewRequestNotFoundException(id));
    }
    const updated: IReviewRequest = { ...current, title: draft.title, body: draft.body };
    this.requests.set(id, updated);
    return Promise.resolve(updated);
  }

  /** @inheritdoc */
  closeReviewRequest(id: string): Promise<IReviewRequest> {
    const current = this.requests.get(id);
    if (current === undefined) {
      return Promise.reject(new ReviewRequestNotFoundException(id));
    }
    const closed: IReviewRequest = { ...current, state: ReviewRequestState.closed };
    this.requests.set(id, closed);
    return Promise.resolve(closed);
  }

  /** @inheritdoc */
  requestReviewers(id: string, reviewers: readonly string[]): Promise<void> {
    if (!this.requests.has(id)) {
      return Promise.reject(new ReviewRequestNotFoundException(id));
    }
    this.printLine(`No forge is configured, so ${reviewers.join(', ')} were not asked to review.`);
    return Promise.resolve();
  }

  /** @inheritdoc */
  upsertComment(id: string, marker: string, body: string): Promise<IReviewComment> {
    if (!this.requests.has(id)) {
      return Promise.reject(new ReviewRequestNotFoundException(id));
    }
    const comment: IReviewComment = { id: `${id}#${marker}`, marker, body };
    const requestComments = this.comments.get(id) ?? new Map<string, IReviewComment>();
    requestComments.set(marker, comment);
    this.comments.set(id, requestComments);
    return Promise.resolve(comment);
  }

  /** @inheritdoc */
  findComment(id: string, marker: string): Promise<IReviewComment | null> {
    return Promise.resolve(this.comments.get(id)?.get(marker) ?? null);
  }

  /**
   * Lists the comments a request holds, in the order their markers were first used.
   *
   * @param id - the request's identifier.
   * @returns the request's comments, one per marker (empty when it has none).
   */
  listComments(id: string): readonly IReviewComment[] {
    return [...(this.comments.get(id)?.values() ?? [])];
  }

  /** @inheritdoc */
  findRelease(): Promise<IRelease | null> {
    return Promise.resolve(null);
  }

  /** @inheritdoc */
  createRelease(draft: IReleaseDraft): Promise<IRelease | null> {
    this.printLine(`No forge is configured, so no release was created for ${draft.tag}.`);
    return Promise.resolve(null);
  }

  /** @inheritdoc */
  uploadAsset(releaseId: string, asset: IReleaseAsset): Promise<void> {
    this.printLine(`No forge is configured, so '${asset.name}' was not uploaded to ${releaseId}.`);
    return Promise.resolve();
  }
}

/**
 * Derives a request's identifier from its branches.
 *
 * @param head - the branch the request brings in.
 * @param base - the branch the request merges into.
 * @returns the identifier, stable for the same pair.
 */
function requestId(head: string, base: string): string {
  return `${head}->${base}`;
}
