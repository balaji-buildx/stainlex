import type {
  IGithubCall,
  IGithubPull,
  IGithubPullBranch,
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

/** The fields a pull request create must carry, in the order a missing one is reported. */
const requiredPullFields = ['title', 'head', 'base'] as const;

/**
 * Builds a branch reference in `owner`'s repository.
 *
 * @param owner - the repository owner.
 * @param ref - the branch name.
 * @returns the reference.
 */
function toBranch(owner: string, ref: string): IGithubPullBranch {
  return { ref, label: `${owner}:${ref}` };
}

/**
 * Finds the pull request the path names.
 *
 * @param call - the request.
 * @returns the pull request, or `undefined`.
 */
function findPull(call: IGithubCall): IGithubPull | undefined {
  return call.repoState.pulls.find((pull) => pull.number === Number(call.params.number));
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
  const number = call.repoState.nextNumber++;
  const [headOwner = call.owner, headRef = ''] = headLabel.split(':');
  return {
    number,
    state: 'open',
    title: input.title,
    body: input.body ?? null,
    draft: input.draft ?? false,
    head: toBranch(headOwner, headRef),
    base: toBranch(call.owner, input.base),
    html_url: `${call.origin}/${call.repoName}/pull/${number}`,
    requested_reviewers: [],
    requested_teams: [],
  };
}

/**
 * Lists pull requests, filtered by `state` (default `open`), `head` (`owner:branch`) and `base`.
 *
 * @param call - the request.
 * @returns the reply.
 */
function listPulls(call: IGithubCall): IGithubReply {
  const state = call.query.get('state') ?? 'open';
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
 * Opens a pull request: 422 when `title`, `head` or `base` is missing, or when an open pull request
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
    return missingFieldReply('PullRequest', field ?? 'title');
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
  pull.title = input.title ?? pull.title;
  pull.body = input.body ?? pull.body;
  pull.state = input.state ?? pull.state;
  pull.base = input.base === undefined ? pull.base : toBranch(call.owner, input.base);
  return { status: 200, body: pull };
}

/**
 * Adds users and teams to a pull request's requested reviewers, skipping those already there.
 *
 * @param pull - the pull request, changed in place.
 * @param reviewers - the user logins.
 * @param teams - the team slugs.
 */
function mergeReviewers(
  pull: IGithubPull,
  reviewers: readonly string[],
  teams: readonly string[],
): void {
  for (const login of reviewers) {
    if (!pull.requested_reviewers.some((user) => user.login === login)) {
      pull.requested_reviewers.push({ login });
    }
  }
  for (const slug of teams) {
    if (!pull.requested_teams.some((team) => team.slug === slug)) {
      pull.requested_teams.push({ slug });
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
  mergeReviewers(pull, reviewers, teams);
  return { status: 201, body: pull };
}

/** The pull request routes: list, create, update and requested reviewers. */
export const pullRoutes: readonly IGithubRoute[] = [
  { method: 'GET', pattern: /^\/pulls$/, handle: listPulls },
  { method: 'POST', pattern: /^\/pulls$/, handle: createPull },
  { method: 'PATCH', pattern: /^\/pulls\/(?<number>\d+)$/, handle: updatePull },
  {
    method: 'POST',
    pattern: /^\/pulls\/(?<number>\d+)\/requested_reviewers$/,
    handle: requestReviewers,
  },
];
