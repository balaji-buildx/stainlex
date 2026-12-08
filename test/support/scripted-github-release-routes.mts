import type {
  IGithubCall,
  IGithubReleaseCreateBody,
  IGithubReleaseTaggedBody,
  IGithubReply,
  IGithubRoute,
} from './interfaces/i-scripted-github-api.js';
import {
  errorReply,
  malformedJsonReply,
  missingFieldReply,
  parseJsonBody,
} from './scripted-github-replies.mts';
import { toAsset, toRelease } from './scripted-github-payloads.mts';

/**
 * Tells whether a create body carries a non-empty `tag_name`.
 *
 * @param input - the parsed body.
 * @returns whether it does.
 */
function isTaggedBody(input: IGithubReleaseCreateBody): input is IGithubReleaseTaggedBody {
  return typeof input.tag_name === 'string' && input.tag_name !== '';
}

/**
 * Answers a release lookup by tag; 404 when none has it.
 *
 * @param call - the request.
 * @returns the reply.
 */
function getReleaseByTag(call: IGithubCall): IGithubReply {
  const tag = decodeURIComponent(call.params.tag ?? '');
  const release = call.repoState.releases.find((candidate) => candidate.tag_name === tag);
  return release === undefined ? errorReply(404, 'Not Found') : { status: 200, body: release };
}

/**
 * Creates a release: 422 when `tag_name` is missing or a release already has that tag.
 *
 * @param call - the request.
 * @returns the reply.
 */
function createRelease(call: IGithubCall): IGithubReply {
  const input = parseJsonBody<IGithubReleaseCreateBody>(call.request.bodyText);
  if (input === undefined) {
    return malformedJsonReply();
  }
  if (!isTaggedBody(input)) {
    return missingFieldReply('Release', 'tag_name');
  }
  if (call.repoState.releases.some((release) => release.tag_name === input.tag_name)) {
    return errorReply(422, 'Validation Failed', [
      { resource: 'Release', code: 'already_exists', field: 'tag_name' },
    ]);
  }
  const release = toRelease(call, input);
  call.repoState.releases.push(release);
  return { status: 201, body: release };
}

/**
 * Attaches an uploaded file to a release: the `name` query names it, the raw body is its bytes, and
 * `Content-Type` is required. 404 for an unknown release; 422 for a missing or duplicate name.
 *
 * @param call - the request.
 * @returns the reply.
 */
function uploadReleaseAsset(call: IGithubCall): IGithubReply {
  const release = call.repoState.releases.find(
    (candidate) => candidate.id === Number(call.params.release_id),
  );
  const name = call.query.get('name');
  const contentType = call.request.headers['content-type'];
  if (release === undefined) {
    return errorReply(404, 'Not Found');
  }
  if (name === null || name === '') {
    return missingFieldReply('ReleaseAsset', 'name');
  }
  if (contentType === undefined) {
    return errorReply(400, 'Content-Type header is required for an asset upload');
  }
  if (release.assets.some((asset) => asset.name === name)) {
    return errorReply(422, 'Validation Failed', [
      { resource: 'ReleaseAsset', code: 'already_exists', field: 'name' },
    ]);
  }
  const asset = toAsset(call, release, { name, contentType, size: call.request.bodyBytes });
  release.assets.push(asset);
  return { status: 201, body: asset };
}

/** The release routes: get by tag, create and asset upload. */
export const releaseRoutes: readonly IGithubRoute[] = [
  {
    operationId: 'repos/get-release-by-tag',
    method: 'GET',
    template: '/releases/tags/{tag}',
    readsQuery: [],
    readsBody: [],
    pattern: /^\/releases\/tags\/(?<tag>[^/]+)$/,
    handle: getReleaseByTag,
  },
  {
    operationId: 'repos/create-release',
    method: 'POST',
    template: '/releases',
    readsQuery: [],
    readsBody: ['tag_name', 'name', 'body', 'draft', 'prerelease', 'target_commitish'],
    pattern: /^\/releases$/,
    handle: createRelease,
  },
  {
    operationId: 'repos/upload-release-asset',
    method: 'POST',
    template: '/releases/{release_id}/assets',
    readsQuery: ['name'],
    readsBody: [],
    pattern: /^\/releases\/(?<release_id>\d+)\/assets$/,
    handle: uploadReleaseAsset,
  },
];
