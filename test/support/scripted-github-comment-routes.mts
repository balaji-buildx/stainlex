import type {
  IGithubCall,
  IGithubCommentWriteBody,
  IGithubReply,
  IGithubRoute,
} from './interfaces/i-scripted-github-api.js';
import {
  errorReply,
  malformedJsonReply,
  missingFieldReply,
  pageReply,
  parseJsonBody,
} from './scripted-github-replies.mts';
import { toComment } from './scripted-github-payloads.mts';

/**
 * Lists the comments of an issue or pull request, oldest first; one with none lists empty.
 *
 * @param call - the request.
 * @returns the reply.
 */
function listComments(call: IGithubCall): IGithubReply {
  const comments = call.repoState.commentsByNumber.get(Number(call.params.issue_number)) ?? [];
  return pageReply(comments, call);
}

/**
 * Adds a comment to an issue or pull request; 422 without a `body`.
 *
 * @param call - the request.
 * @returns the reply.
 */
function createComment(call: IGithubCall): IGithubReply {
  const input = parseJsonBody<IGithubCommentWriteBody>(call.request.bodyText);
  if (input === undefined) {
    return malformedJsonReply();
  }
  if (input.body === undefined) {
    return missingFieldReply('IssueComment', 'body');
  }
  const number = Number(call.params.issue_number);
  const comment = toComment(call, number, input.body);
  call.repoState.commentsByNumber.set(number, [
    ...(call.repoState.commentsByNumber.get(number) ?? []),
    comment,
  ]);
  return { status: 201, body: comment };
}

/**
 * Replaces a comment's text in place, found by its id across the repository; 404 for an unknown id.
 *
 * @param call - the request.
 * @returns the reply.
 */
function updateComment(call: IGithubCall): IGithubReply {
  const input = parseJsonBody<IGithubCommentWriteBody>(call.request.bodyText);
  const comment = [...call.repoState.commentsByNumber.values()]
    .flat()
    .find((candidate) => candidate.id === Number(call.params.comment_id));
  if (comment === undefined) {
    return errorReply(404, 'Not Found');
  }
  if (input === undefined) {
    return malformedJsonReply();
  }
  if (input.body === undefined) {
    return missingFieldReply('IssueComment', 'body');
  }
  comment.body = input.body;
  return { status: 200, body: comment };
}

/** The issue comment routes: list, create and update by id. */
export const commentRoutes: readonly IGithubRoute[] = [
  {
    operationId: 'issues/list-comments',
    method: 'GET',
    template: '/issues/{issue_number}/comments',
    readsQuery: ['per_page', 'page'],
    readsBody: [],
    pattern: /^\/issues\/(?<issue_number>\d+)\/comments$/,
    handle: listComments,
  },
  {
    operationId: 'issues/create-comment',
    method: 'POST',
    template: '/issues/{issue_number}/comments',
    readsQuery: [],
    readsBody: ['body'],
    pattern: /^\/issues\/(?<issue_number>\d+)\/comments$/,
    handle: createComment,
  },
  {
    operationId: 'issues/update-comment',
    method: 'PATCH',
    template: '/issues/comments/{comment_id}',
    readsQuery: [],
    readsBody: ['body'],
    pattern: /^\/issues\/comments\/(?<comment_id>\d+)$/,
    handle: updateComment,
  },
];
