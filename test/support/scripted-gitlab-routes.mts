import type {
  IGitlabCall,
  IGitlabMergeRequest,
  IGitlabNote,
  IGitlabReply,
  IGitlabRoute,
  IGitlabUser,
} from './interfaces/i-scripted-gitlab-api.js';

/** What a list returns per page when the request names no usable `per_page` (GitLab: 20). */
const defaultPageSize = 20;

/** The most a list returns per page (GitLab: 100). */
const maxPageSize = 100;

/** The `created_at` of every merge request the fake opens: one fixed time, so answers never vary. */
const fixedCreationTime = '1970-01-01T00:00:00Z';

/** The fields a merge request write may carry. */
interface IMergeRequestInput {
  source_branch?: string;
  target_branch?: string;
  title?: string;
  description?: string;
  reviewer_ids?: number[];
  state_event?: string;
}

/** What `state_event` sets `state` to (GitLab: `close` and `reopen`). */
const statesByEvent: Readonly<Record<string, string>> = { close: 'closed', reopen: 'opened' };

/** The note write body. */
interface INoteInput {
  body?: string;
}

/**
 * Builds an error answer in the `{ message }` shape.
 *
 * @param status - the HTTP status.
 * @param message - the reason.
 * @returns the reply.
 */
function errorReply(status: number, message: string): IGitlabReply {
  return { status, body: { message } };
}

/**
 * Parses a JSON object body.
 *
 * @param bodyText - the raw body; empty means an empty object.
 * @returns the parsed body, or `undefined` when it is not a JSON object.
 */
function parseBody<TBody extends object>(bodyText: string): TBody | undefined {
  try {
    const parsed = JSON.parse(bodyText === '' ? '{}' : bodyText) as TBody | null;
    return typeof parsed === 'object' && parsed !== null ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Takes one page of a list by `page` and `per_page`.
 *
 * @param items - the whole list.
 * @param query - the request's query.
 * @returns the page.
 */
function pageOf<TItem>(items: readonly TItem[], query: URLSearchParams): TItem[] {
  const positive = (text: string | null, fallback: number): number => {
    const value = Number(text);
    return Number.isInteger(value) && value >= 1 ? value : fallback;
  };
  const perPage = Math.min(positive(query.get('per_page'), defaultPageSize), maxPageSize);
  const page = positive(query.get('page'), 1);
  return items.slice((page - 1) * perPage, page * perPage);
}

/**
 * Finds a merge request by its `iid` in the call's project.
 *
 * @param call - the request.
 * @returns the merge request, or `undefined`.
 */
function findMergeRequest(call: IGitlabCall): IGitlabMergeRequest | undefined {
  return call.project.mergeRequests.find((mr) => mr.iid === Number(call.params.iid));
}

/**
 * Resolves reviewer ids to the seeded users; `0` and unknown ids are dropped.
 *
 * @param call - the request, for the seeded users.
 * @param ids - the ids sent.
 * @returns the users.
 */
function toReviewers(call: IGitlabCall, ids: readonly number[] | undefined): IGitlabUser[] {
  return call.users.filter((user) => ids?.includes(user.id) === true);
}

/**
 * Lists a project's merge requests, filtered by `state`, `source_branch` and `target_branch`.
 *
 * @param call - the request.
 * @returns the reply.
 */
function listMergeRequests(call: IGitlabCall): IGitlabReply {
  const { query } = call;
  const matches = call.project.mergeRequests.filter(
    (mr) =>
      ['all', mr.state].includes(query.get('state') ?? 'all') &&
      (query.get('source_branch') ?? mr.source_branch) === mr.source_branch &&
      (query.get('target_branch') ?? mr.target_branch) === mr.target_branch,
  );
  return { status: 200, body: pageOf(matches, query) };
}

/**
 * Opens a merge request; 400 without `source_branch`, `target_branch` and `title`.
 *
 * @param call - the request.
 * @returns the reply.
 */
function createMergeRequest(call: IGitlabCall): IGitlabReply {
  const input = parseBody<IMergeRequestInput>(call.request.bodyText);
  if (
    input?.source_branch === undefined ||
    input.target_branch === undefined ||
    input.title === undefined
  ) {
    return errorReply(400, 'source_branch, target_branch, title are missing');
  }
  const iid = call.project.mergeRequests.length + 1;
  const created: IGitlabMergeRequest = {
    id: iid + 1000,
    iid,
    web_url: `${call.origin}/${call.projectPath}/-/merge_requests/${String(iid)}`,
    source_branch: input.source_branch,
    target_branch: input.target_branch,
    title: input.title,
    description: input.description ?? '',
    state: 'opened',
    reviewers: toReviewers(call, input.reviewer_ids),
    created_at: fixedCreationTime,
  };
  call.project.mergeRequests.push(created);
  return { status: 201, body: created };
}

/**
 * Serves one merge request; 404 for an unknown `iid`.
 *
 * @param call - the request.
 * @returns the reply.
 */
function getMergeRequest(call: IGitlabCall): IGitlabReply {
  const found = findMergeRequest(call);
  return found === undefined ? errorReply(404, '404 Not found') : { status: 200, body: found };
}

/**
 * Updates a merge request's title, description, reviewers and state; `reviewer_ids` replaces
 * the reviewers, and `state_event` (`close` or `reopen`) sets the state; 400 for another event.
 *
 * @param call - the request.
 * @returns the reply.
 */
function updateMergeRequest(call: IGitlabCall): IGitlabReply {
  const found = findMergeRequest(call);
  const input = parseBody<IMergeRequestInput>(call.request.bodyText);
  if (found === undefined) {
    return errorReply(404, '404 Not found');
  }
  if (input === undefined) {
    return errorReply(400, 'body is not a JSON object');
  }
  const state = input.state_event === undefined ? found.state : statesByEvent[input.state_event];
  if (state === undefined) {
    return errorReply(400, 'state_event does not have a valid value');
  }
  found.state = state;
  found.title = input.title ?? found.title;
  found.description = input.description ?? found.description;
  found.reviewers =
    input.reviewer_ids === undefined ? found.reviewers : toReviewers(call, input.reviewer_ids);
  return { status: 200, body: found };
}

/**
 * Lists a merge request's notes; `sort` defaults to `desc`, as GitLab's does.
 *
 * @param call - the request.
 * @returns the reply.
 */
function listNotes(call: IGitlabCall): IGitlabReply {
  const notes = call.project.notesByIid.get(Number(call.params.iid)) ?? [];
  const ordered = call.query.get('sort') === 'asc' ? notes : [...notes].reverse();
  return { status: 200, body: pageOf(ordered, call.query) };
}

/**
 * Adds a note to a merge request; 404 for an unknown merge request, 400 without a `body`.
 *
 * @param call - the request.
 * @returns the reply.
 */
function createNote(call: IGitlabCall): IGitlabReply {
  const input = parseBody<INoteInput>(call.request.bodyText);
  if (findMergeRequest(call) === undefined) {
    return errorReply(404, '404 Not found');
  }
  if (input?.body === undefined) {
    return errorReply(400, 'body is missing');
  }
  const iid = Number(call.params.iid);
  const notes = call.project.notesByIid.get(iid) ?? [];
  const note: IGitlabNote = { id: notes.length + 1, body: input.body, system: false };
  call.project.notesByIid.set(iid, [...notes, note]);
  return { status: 201, body: note };
}

/**
 * Replaces a note's text; 404 for an unknown note, 400 without a `body`.
 *
 * @param call - the request.
 * @returns the reply.
 */
function updateNote(call: IGitlabCall): IGitlabReply {
  const input = parseBody<INoteInput>(call.request.bodyText);
  const notes = call.project.notesByIid.get(Number(call.params.iid)) ?? [];
  const note = notes.find((candidate) => candidate.id === Number(call.params.noteId));
  if (note === undefined) {
    return errorReply(404, '404 Not found');
  }
  if (input?.body === undefined) {
    return errorReply(400, 'body is missing');
  }
  note.body = input.body;
  return { status: 200, body: note };
}

/**
 * Looks users up by `username`, case-insensitively (UNCONFIRMED: GitLab's docs read did not say); answers an array.
 *
 * @param call - the request.
 * @returns the reply.
 */
function lookUpUsers(call: IGitlabCall): IGitlabReply {
  const name = (call.query.get('username') ?? '').toLowerCase();
  return { status: 200, body: call.users.filter((user) => user.username.toLowerCase() === name) };
}

/**
 * Lists the repository tree at `ref`: with `recursive=true` every file and the directories above
 * it, else the root's entries; 404 for a ref that was not seeded, as GitLab answers for an unknown
 * ref. The listing is in path order and is paged by `per_page` and `page`.
 *
 * @param call - the request.
 * @returns the reply.
 */
function listRepositoryTree(call: IGitlabCall): IGitlabReply {
  const paths = call.project.filesByRef.get(call.query.get('ref') ?? '');
  if (paths === undefined) {
    return errorReply(404, '404 Tree Not Found');
  }
  const directories = new Set(
    paths.flatMap((path) =>
      path
        .split('/')
        .slice(0, -1)
        .map((_segment, index, segments) => segments.slice(0, index + 1).join('/')),
    ),
  );
  const entries = [
    ...[...directories].map((path) => ({ path, type: 'tree' })),
    ...paths.map((path) => ({ path, type: 'blob' })),
  ].sort((left, right) => left.path.localeCompare(right.path));
  const isRecursive = call.query.get('recursive') === 'true';
  const listed = isRecursive ? entries : entries.filter((entry) => !entry.path.includes('/'));
  return { status: 200, body: pageOf(listed, call.query) };
}

const projectBase = '^/api/v4/projects/(?<project>[^/]+)';

/** Every route the fake serves. */
export const gitlabRoutes: readonly IGitlabRoute[] = [
  {
    method: 'GET',
    pattern: new RegExp(`${projectBase}/merge_requests$`),
    handle: listMergeRequests,
  },
  {
    method: 'POST',
    pattern: new RegExp(`${projectBase}/merge_requests$`),
    handle: createMergeRequest,
  },
  {
    method: 'GET',
    pattern: new RegExp(`${projectBase}/merge_requests/(?<iid>\\d+)$`),
    handle: getMergeRequest,
  },
  {
    method: 'PUT',
    pattern: new RegExp(`${projectBase}/merge_requests/(?<iid>\\d+)$`),
    handle: updateMergeRequest,
  },
  {
    method: 'GET',
    pattern: new RegExp(`${projectBase}/merge_requests/(?<iid>\\d+)/notes$`),
    handle: listNotes,
  },
  {
    method: 'POST',
    pattern: new RegExp(`${projectBase}/merge_requests/(?<iid>\\d+)/notes$`),
    handle: createNote,
  },
  {
    method: 'PUT',
    pattern: new RegExp(`${projectBase}/merge_requests/(?<iid>\\d+)/notes/(?<noteId>\\d+)$`),
    handle: updateNote,
  },
  {
    method: 'GET',
    pattern: new RegExp(`${projectBase}/repository/tree$`),
    handle: listRepositoryTree,
  },
  { method: 'GET', pattern: /^\/api\/v4\/users$/, handle: lookUpUsers },
];
