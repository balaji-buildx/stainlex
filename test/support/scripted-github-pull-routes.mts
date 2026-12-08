import type {
  IGithubCall,
  IGithubPull,
  IGithubPullCreateBody,
  IGithubPullWriteBody,
  IGithubRepoState,
  IGithubReply,
  IGithubReviewersBody,
  IGithubRoute,
} from './interfaces/i-scripted-github-api.js';
import {
  errorReply,
  malformedJsonReply,
  missingFieldReply,
  pageReply,
  parseJsonBody,
} from './scripted-github-replies.mts';
import { toBranch, toPull, toTeam, toUser } from './scripted-github-payloads.mts';

/** The `state` values the list endpoint accepts; the spec compares them with the description's enum. */
export const pullListStates: readonly string[] = ['open', 'closed', 'all'];

/** The `state` values an update accepts; the spec compares them with the description's enum. */
export const pullUpdateStates: readonly string[] = ['open', 'closed'];

/** The 422 answer for a `state` the description does not enumerate. */
const invalidStateReply: IGithubReply = errorReply(422, 'Validation Failed', [
  { resource: 'PullRequest', code: 'invalid', field: 'state' },
]);

/** The fields the schema requires of a pull request create, in the order a missing one is reported. */
const requiredPullFields = ['head', 'base'] as const;

/**
 * Finds the pull request the path names.
 *
 * @param call - the request.
 * @returns the pull request, or `undefined`.
 */
function findPull(call: IGithubCall): IGithubPull | undefined {
  return call.repoState.pulls.find((pull) => pull.number === Number(call.params.pull_number));
}

/**
 * Tells whether a create body carries every required field, non-empty.
 *
 * @param input - the parsed body.
 * @returns whether it is a complete create body.
 */
function isPullCreateBody(input: IGithubPullWriteBody): input is IGithubPullCreateBody {
  return requiredPullFields.every(
    (field) => typeof input[field] === 'string' && input[field] !== '',
  );
}

/**
 * Tells whether an open pull request already exists for a head and base.
 *
 * @param repoState - the repository's state.
 * @param headLabel - `owner:branch`.
 * @param base - the base branch name.
 * @returns whether one does.
 */
function hasOpenPull(repoState: IGithubRepoState, headLabel: string, base: string): boolean {
  return repoState.pulls.some(
    (pull) => pull.state === 'open' && pull.head.label === headLabel && pull.base.ref === base,
  );
}

/**
 * Builds a new open pull request from a complete create body, taking the repository's next number.
 *
 * @param call - the request.
 * @param input - the complete create body.
 * @param headLabel - the head as `owner:branch`.
 * @returns the pull request, not yet stored.
 */
function buildPull(
  call: IGithubCall,
  input: IGithubPullCreateBody,
  headLabel: string,
): IGithubPull {
  const [headOwner = call.owner, headRef = ''] = headLabel.split(':');
  return toPull(call, {
    title: input.title ?? '',
    body: input.body ?? null,
    draft: input.draft ?? false,
    head: toBranch(call, headOwner, headRef),
    base: toBranch(call, call.owner, input.base),
  });
}

/**
 * Lists pull requests, filtered by `state` (default `open`), `head` (`owner:branch`) and `base`.
 *
 * @param call - the request.
 * @returns the reply.
 */
function listPulls(call: IGithubCall): IGithubReply {
  const state = call.query.get('state') ?? 'open';
  if (!pullListStates.includes(state)) {
    return invalidStateReply;
  }
  const head = call.query.get('head');
  const base = call.query.get('base');
  const matching = call.repoState.pulls.filter(
    (pull) =>
      (state === 'all' || pull.state === state) &&
      (head === null || pull.head.label === head) &&
      (base === null || pull.base.ref === base),
  );
  return pageReply(matching, call);
}

/**
 * Opens a pull request: 422 when `head` or `base` is missing, or when an open pull request
 * already exists for the same head and base. A bare `head` branch name is taken to be in the
 * repository's own owner.
 *
 * @param call - the request.
 * @returns the reply.
 */
function createPull(call: IGithubCall): IGithubReply {
  const input = parseJsonBody<IGithubPullWriteBody>(call.request.bodyText);
  if (input === undefined) {
    return malformedJsonReply();
  }
  if (!isPullCreateBody(input)) {
    const field = requiredPullFields.find(
      (name) => input[name] === undefined || input[name] === '',
    );
    return missingFieldReply('PullRequest', field ?? 'head');
  }
  const headLabel = input.head.includes(':') ? input.head : `${call.owner}:${input.head}`;
  if (hasOpenPull(call.repoState, headLabel, input.base)) {
    return errorReply(422, 'Validation Failed', [
      {
        resource: 'PullRequest',
        code: 'custom',
        message: `A pull request already exists for ${headLabel}.`,
      },
    ]);
  }
  const pull = buildPull(call, input, headLabel);
  call.repoState.pulls.push(pull);
  return { status: 201, body: pull };
}

/**
 * Applies an update body to a pull request; a field not sent is kept.
 *
 * @param call - the request.
 * @param pull - the pull request, changed in place.
 * @param input - the update body.
 */
function applyPullUpdate(call: IGithubCall, pull: IGithubPull, input: IGithubPullWriteBody): void {
  pull.title = input.title ?? pull.title;
  pull.body = input.body ?? pull.body;
  pull.state = input.state ?? pull.state;
  pull.base = input.base === undefined ? pull.base : toBranch(call, call.owner, input.base);
}

/**
 * Updates a pull request's `title`, `body`, `state` and `base`; a field not sent is kept.
 *
 * @param call - the request.
 * @returns the reply.
 */
function updatePull(call: IGithubCall): IGithubReply {
  const pull = findPull(call);
  const input = parseJsonBody<IGithubPullWriteBody>(call.request.bodyText);
  if (pull === undefined) {
    return errorReply(404, 'Not Found');
  }
  if (input === undefined) {
    return malformedJsonReply();
  }
  if (input.state !== undefined && !pullUpdateStates.includes(input.state)) {
    return invalidStateReply;
  }
  applyPullUpdate(call, pull, input);
  return { status: 200, body: pull };
}

/**
 * Adds users and teams to a pull request's requested reviewers, skipping those already there.
 *
 * @param call - the request.
 * @param pull - the pull request, changed in place.
 * @param reviewers - the user logins.
 * @param teams - the team slugs.
 */
function mergeReviewers(
  call: IGithubCall,
  pull: IGithubPull,
  reviewers: readonly string[],
  teams: readonly string[],
): void {
  for (const login of reviewers) {
    if (!pull.requested_reviewers.some((user) => user.login === login)) {
      pull.requested_reviewers.push(toUser(call, login));
    }
  }
  for (const slug of teams) {
    if (!pull.requested_teams.some((team) => team.slug === slug)) {
      pull.requested_teams.push(toTeam(call, slug));
    }
  }
}

/**
 * Requests reviewers on a pull request: 404 for an unknown one, 422 when no user or team is named.
 *
 * @param call - the request.
 * @returns the reply, whose body is the updated pull request.
 */
function requestReviewers(call: IGithubCall): IGithubReply {
  const pull = findPull(call);
  const input = parseJsonBody<IGithubReviewersBody>(call.request.bodyText);
  if (pull === undefined) {
    return errorReply(404, 'Not Found');
  }
  if (input === undefined) {
    return malformedJsonReply();
  }
  const { reviewers = [], team_reviewers: teams = [] } = input;
  if (reviewers.length === 0 && teams.length === 0) {
    return errorReply(422, 'Validation Failed', [
      { resource: 'PullRequest', code: 'custom', message: 'No reviewers or team reviewers given.' },
    ]);
  }
  mergeReviewers(call, pull, reviewers, teams);
  return { status: 201, body: pull };
}

/** The pull request routes: list, create, update and requested reviewers. */
export const pullRoutes: readonly IGithubRoute[] = [
  {
    operationId: 'pulls/list',
    method: 'GET',
    template: '/pulls',
    readsQuery: ['state', 'head', 'base', 'per_page', 'page'],
    readsBody: [],
    pattern: /^\/pulls$/,
    handle: listPulls,
  },
  {
    operationId: 'pulls/create',
    method: 'POST',
    template: '/pulls',
    readsQuery: [],
    readsBody: ['title', 'body', 'head', 'base', 'draft'],
    pattern: /^\/pulls$/,
    handle: createPull,
  },
  {
    operationId: 'pulls/update',
    method: 'PATCH',
    template: '/pulls/{pull_number}',
    readsQuery: [],
    readsBody: ['title', 'body', 'state', 'base'],
    pattern: /^\/pulls\/(?<pull_number>\d+)$/,
    handle: updatePull,
  },
  {
    operationId: 'pulls/request-reviewers',
    method: 'POST',
    template: '/pulls/{pull_number}/requested_reviewers',
    readsQuery: [],
    readsBody: ['reviewers', 'team_reviewers'],
    pattern: /^\/pulls\/(?<pull_number>\d+)\/requested_reviewers$/,
    handle: requestReviewers,
  },
];
