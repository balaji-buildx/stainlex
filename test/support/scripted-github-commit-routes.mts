import type {
  IGithubCall,
  IGithubReply,
  IGithubRoute,
} from './interfaces/i-scripted-github-api.js';
import { pageReply } from './scripted-github-replies.mts';

/**
 * Lists the pull requests associated with a commit: a merged one whose merge commit it is, and any
 * whose head is at it. The pinned description says GitHub lists the merged pull request that
 * introduced a commit on the default branch, and open and merged ones otherwise; the fake does not
 * know which branch a commit is on, so it serves both kinds.
 *
 * @param call - the request.
 * @returns the reply.
 */
function listPullsForCommit(call: IGithubCall): IGithubReply {
  const commit = call.params.commit_sha;
  const matching = call.repoState.pulls.filter(
    (pull) => pull.merge_commit_sha === commit || pull.head.sha === commit,
  );
  return pageReply(matching, call);
}

/** The commit routes: the pull requests associated with a commit. */
export const commitRoutes: readonly IGithubRoute[] = [
  {
    operationId: 'repos/list-pull-requests-associated-with-commit',
    method: 'GET',
    template: '/commits/{commit_sha}/pulls',
    readsQuery: ['per_page', 'page'],
    readsBody: [],
    pattern: /^\/commits\/(?<commit_sha>[^/]+)\/pulls$/,
    handle: listPullsForCommit,
  },
];
