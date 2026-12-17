import type { IPostmanMergeState } from '../interfaces/i-postman-merge-state.js';
import type { IPostmanRemoteItem } from '../interfaces/i-postman-remote-collection.js';
import type { IPostmanRequestItem } from '../interfaces/i-postman-request-item.js';
import type { IPostmanResponse } from '../interfaces/i-postman-response.js';
import { isContainedIn, isSameJson } from './postman-json-comparison.function.js';
import type { PostmanRequestMatchService } from './postman-request-match.service.js';

/**
 * Matches one generated request to a remote one and merges the two (design 2, §6, PC-12): stainlex owns the URL,
 * method, headers, body, auth, name and description; the team owns the request's scripts and the examples it saved.
 */
export class PostmanRequestMergeService {
  /**
   * @param requestMatchService - keys each side's request by its `method` and `url.path` (design §3.4).
   */
  constructor(private readonly requestMatchService: PostmanRequestMatchService) {}

  /**
   * Builds the request push sends for a generated request, and records it in the change report.
   *
   * A generated request matches the first remote request of its key that no other generated request took, never by
   * name, so a request renamed by hand still matches and gets its generated name back.
   *
   * @param generated - the request from the file `generate` wrote.
   * @param state - the merge's remote index; its `matchedRequests`, `added`, `changed` and `unchangedCount` are
   *   updated.
   * @returns the generated request as it is when nothing matches (added); otherwise the generated request with the
   *   remote ID, the remote scripts, the generated examples with the remote IDs of the same-named remote ones, then
   *   every remote example whose name the generated request does not hold.
   */
  mergeRequest(generated: IPostmanRequestItem, state: IPostmanMergeState): IPostmanRequestItem {
    const name = generated.name ?? '';
    const key =
      typeof generated.request === 'string'
        ? generated.request
        : this.requestMatchService.toRequestKey(generated.request);
    const remote = state.remoteRequestsByKey.get(key);
    if (remote === undefined || state.matchedRequests.has(remote)) {
      state.added.push(name);
      return generated;
    }
    state.matchedRequests.add(remote);
    const merged: IPostmanRequestItem = {
      ...generated,
      id: remote.id,
      event: remote.event,
      response: this.mergeResponses(generated.response ?? [], remote.response ?? []),
    };
    if (this.isUnchanged(merged, remote)) {
      state.unchangedCount += 1;
    } else {
      state.changed.push(name);
    }
    return merged;
  }

  /**
   * Tells whether a merged request leaves its remote match as it is (design 2, §6: changed when any generated field
   * differs). The name, the description and the request (URL, method, headers, body, auth) are compared exactly, so a
   * header added by hand, which the push removes, is a change; the examples are compared by what the merge sends, as
   * the Postman API adds fields of its own to each.
   */
  private isUnchanged(merged: IPostmanRequestItem, remote: IPostmanRemoteItem): boolean {
    return (
      merged.name === remote.name &&
      isSameJson(merged.description, remote.description) &&
      isSameJson(merged.request, remote.request) &&
      isContainedIn(merged.response, remote.response)
    );
  }

  /**
   * Replaces the remote examples by name: a generated one takes the ID of the first remote one of its name; a remote
   * one with a name the converter did not write is the team's, and is kept after the generated ones.
   */
  private mergeResponses(
    generated: readonly IPostmanResponse[],
    remote: readonly IPostmanResponse[],
  ): IPostmanResponse[] {
    const generatedNames = new Set(generated.map(({ name }) => name));
    return [
      ...generated.map((response) => {
        const remoteId = remote.find(({ name }) => name === response.name)?.id;
        return remoteId === undefined ? response : { ...response, id: remoteId };
      }),
      ...remote.filter(({ name }) => !generatedNames.has(name)),
    ];
  }
}
