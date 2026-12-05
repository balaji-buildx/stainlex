import type {
  IGithubCall,
  IGithubReply,
  IGithubRoute,
} from './interfaces/i-scripted-github-api.js';
import type { IGithubTreeEntry } from './interfaces/i-scripted-github-tree.js';
import { errorReply } from './scripted-github-replies.mts';

/** The mode of a regular file, and of a directory, as `ls-tree` prints them. */
const fileMode = '100644';
const directoryMode = '040000';

/** A fixed all-zero object id: the fake holds no objects. */
const fixedObjectId = '0'.repeat(40);

/**
 * Lists the files a test seeded at a revision, with the directories above them, as the recursive
 * `git/get-tree` does. A revision that was not seeded is a `404`, as an unknown ref is on GitHub;
 * a seed marked truncated answers `truncated: true`. Without `recursive`, GitHub lists one level;
 * the fake serves only the recursive form the adapter calls, and answers `422` otherwise.
 *
 * @param call - the request.
 * @returns the reply.
 */
function getTree(call: IGithubCall): IGithubReply {
  const seed = call.repoState.trees.get(decodeURIComponent(call.params.tree_sha ?? ''));
  if (seed === undefined) {
    return errorReply(404, 'Not Found');
  }
  if (call.query.get('recursive') === null) {
    return errorReply(422, 'Validation Failed');
  }
  const directories = new Set(
    seed.paths.flatMap((path) =>
      path
        .split('/')
        .slice(0, -1)
        .map((_segment, index, segments) => segments.slice(0, index + 1).join('/')),
    ),
  );
  const tree: IGithubTreeEntry[] = [
    ...[...directories].map((path) => ({
      path,
      mode: directoryMode,
      type: 'tree',
      sha: fixedObjectId,
    })),
    ...seed.paths.map((path) => ({ path, mode: fileMode, type: 'blob', sha: fixedObjectId })),
  ];
  return { status: 200, body: { sha: fixedObjectId, truncated: seed.isTruncated, tree } };
}

/** The tree routes: one tree, listed recursively. */
export const treeRoutes: readonly IGithubRoute[] = [
  {
    operationId: 'git/get-tree',
    method: 'GET',
    template: '/git/trees/{tree_sha}',
    readsQuery: ['recursive'],
    readsBody: [],
    pattern: /^\/git\/trees\/(?<tree_sha>[^/]+)$/,
    handle: getTree,
  },
];
