import type {
  IGithubAssetUpload,
  IGithubCall,
  IGithubIssueComment,
  IGithubPull,
  IGithubPullBranch,
  IGithubPullLinks,
  IGithubRelease,
  IGithubReleaseTaggedBody,
  IGithubReleaseAsset,
  IGithubTeam,
  IGithubUser,
} from './interfaces/i-scripted-github-api.js';

/** The one timestamp the fake serves: fixed, so output is deterministic (P3). */
export const fixedTimestamp = '1970-01-01T00:00:00Z';

/** The one commit id the fake serves. */
const zeroSha = '0'.repeat(40);

/**
 * Builds the user a payload names: a `Bot` for a login ending in `[bot]`, else a `User`.
 *
 * @param call - the request, for the origin and the owner.
 * @param login - the user's login.
 * @returns the user, with every field the `simple-user` schema requires.
 */
export function toUser(call: IGithubCall, login: string): IGithubUser {
  const url = `${call.origin}/users/${login}`;
  return {
    login,
    id: 1,
    node_id: `U_${login}`,
    avatar_url: `${call.origin}/avatars/${login}`,
    gravatar_id: null,
    url,
    html_url: `${call.origin}/${login}`,
    followers_url: `${url}/followers`,
    following_url: `${url}/following{/other_user}`,
    gists_url: `${url}/gists{/gist_id}`,
    starred_url: `${url}/starred{/owner}{/repo}`,
    subscriptions_url: `${url}/subscriptions`,
    organizations_url: `${url}/orgs`,
    repos_url: `${url}/repos`,
    events_url: `${url}/events{/privacy}`,
    received_events_url: `${url}/received_events`,
    type: login.endsWith('[bot]') ? 'Bot' : 'User',
    site_admin: false,
  };
}

/**
 * Builds a team a review was requested from.
 *
 * @param call - the request, for the origin and the owner.
 * @param slug - the team's slug.
 * @returns the team, with every field the `team-simple` schema requires.
 */
export function toTeam(call: IGithubCall, slug: string): IGithubTeam {
  const url = `${call.origin}/organizations/1/team/${slug}`;
  return {
    id: 1,
    node_id: `T_${slug}`,
    url,
    members_url: `${url}/members{/member}`,
    name: slug,
    description: null,
    permission: 'pull',
    html_url: `${call.origin}/orgs/${call.owner}/teams/${slug}`,
    repositories_url: `${url}/repos`,
    slug,
    parent: null,
    type: 'organization',
  };
}

/**
 * Builds a branch reference in `owner`'s repository.
 *
 * @param call - the request.
 * @param owner - the branch owner.
 * @param ref - the branch name.
 * @returns the reference, whose `repo` is `null` (the departure on `IGithubPullBranch`).
 */
export function toBranch(call: IGithubCall, owner: string, ref: string): IGithubPullBranch {
  return { label: `${owner}:${ref}`, ref, repo: null, sha: zeroSha, user: toUser(call, owner) };
}

/**
 * Builds a pull request's `_links`.
 *
 * @param call - the request.
 * @param number - the pull request's number.
 * @returns the links, with every key the schema requires.
 */
function toPullLinks(call: IGithubCall, number: number): IGithubPullLinks {
  const api = `${call.origin}/repos/${call.repoName}`;
  const self = `${api}/pulls/${number}`;
  return {
    comments: { href: `${api}/issues/${number}/comments` },
    commits: { href: `${self}/commits` },
    statuses: { href: `${api}/statuses/${zeroSha}` },
    html: { href: `${call.origin}/${call.repoName}/pull/${number}` },
    issue: { href: `${api}/issues/${number}` },
    review_comments: { href: `${self}/comments` },
    review_comment: { href: `${api}/pulls/comments{/number}` },
    self: { href: self },
  };
}

/**
 * Builds a new open pull request.
 *
 * @param call - the request; the pull takes the repository's next number and object id.
 * @param fields - the pull request's title, body, draft flag and branches.
 * @param fields.title - the title.
 * @param fields.body - the description, or `null`.
 * @param fields.draft - whether it is a draft.
 * @param fields.head - the head branch.
 * @param fields.base - the base branch.
 * @returns the pull request, not yet stored.
 */
export function toPull(
  call: IGithubCall,
  fields: Pick<IGithubPull, 'title' | 'body' | 'draft' | 'head' | 'base'>,
): IGithubPull {
  const number = call.repoState.nextNumber++;
  const api = `${call.origin}/repos/${call.repoName}`;
  const html = `${call.origin}/${call.repoName}/pull/${number}`;
  const self = `${api}/pulls/${number}`;
  return {
    ...fields,
    url: self,
    id: call.repoState.nextObjectId++,
    node_id: `PR_${number}`,
    html_url: html,
    diff_url: `${html}.diff`,
    patch_url: `${html}.patch`,
    issue_url: `${api}/issues/${number}`,
    commits_url: `${self}/commits`,
    review_comments_url: `${self}/comments`,
    review_comment_url: `${api}/pulls/comments{/number}`,
    comments_url: `${api}/issues/${number}/comments`,
    statuses_url: `${api}/statuses/${zeroSha}`,
    number,
    state: 'open',
    locked: false,
    user: toUser(call, call.owner),
    labels: [],
    milestone: null,
    active_lock_reason: null,
    created_at: fixedTimestamp,
    updated_at: fixedTimestamp,
    closed_at: null,
    merged_at: null,
    merge_commit_sha: null,
    assignee: null,
    assignees: [],
    requested_reviewers: [],
    requested_teams: [],
    _links: toPullLinks(call, number),
    author_association: 'OWNER',
    auto_merge: null,
    merged: false,
    mergeable: null,
    rebaseable: null,
    mergeable_state: 'unknown',
    merged_by: null,
    comments: 0,
    review_comments: 0,
    maintainer_can_modify: false,
    commits: 0,
    additions: 0,
    deletions: 0,
    changed_files: 0,
  };
}

/**
 * Builds a new issue comment.
 *
 * @param call - the request; the comment takes the repository's next object id.
 * @param issueNumber - the issue or pull request it is on.
 * @param body - the comment text.
 * @returns the comment, not yet stored.
 */
export function toComment(
  call: IGithubCall,
  issueNumber: number,
  body: string,
): IGithubIssueComment {
  const id = call.repoState.nextObjectId++;
  const api = `${call.origin}/repos/${call.repoName}`;
  return {
    id,
    node_id: `IC_${id}`,
    url: `${api}/issues/comments/${id}`,
    body,
    html_url: `${call.origin}/${call.repoName}/issues/${issueNumber}#issuecomment-${id}`,
    issue_url: `${api}/issues/${issueNumber}`,
    user: toUser(call, call.actorLogin),
    created_at: fixedTimestamp,
    updated_at: fixedTimestamp,
  };
}

/**
 * Builds a new release, defaulting what the body leaves out.
 *
 * @param call - the request; the release takes the repository's next object id.
 * @param input - the create body, with its `tag_name`.
 * @returns the release, not yet stored.
 */
export function toRelease(call: IGithubCall, input: IGithubReleaseTaggedBody): IGithubRelease {
  const id = call.repoState.nextObjectId++;
  const api = `${call.origin}/repos/${call.repoName}`;
  return {
    tag_name: input.tag_name,
    target_commitish: input.target_commitish ?? 'main',
    name: input.name ?? null,
    body: input.body ?? null,
    draft: input.draft ?? false,
    prerelease: input.prerelease ?? false,
    id,
    node_id: `RE_${id}`,
    url: `${api}/releases/${id}`,
    html_url: `${call.origin}/${call.repoName}/releases/tag/${input.tag_name}`,
    assets_url: `${api}/releases/${id}/assets`,
    upload_url: `${api}/releases/${id}/assets{?name,label}`,
    tarball_url: null,
    zipball_url: null,
    created_at: fixedTimestamp,
    published_at: input.draft === true ? null : fixedTimestamp,
    author: toUser(call, call.owner),
    assets: [],
  };
}

/**
 * Builds a new release asset.
 *
 * @param call - the request; the asset takes the repository's next object id.
 * @param release - the release it is attached to.
 * @param upload - the uploaded file's name, content type and size.
 * @param upload.name - the file name.
 * @param upload.contentType - the `Content-Type` of the upload.
 * @param upload.size - the byte count.
 * @returns the asset, not yet stored.
 */
export function toAsset(
  call: IGithubCall,
  release: IGithubRelease,
  upload: IGithubAssetUpload,
): IGithubReleaseAsset {
  const id = call.repoState.nextObjectId++;
  return {
    id,
    node_id: `RA_${id}`,
    url: `${call.origin}/repos/${call.repoName}/releases/assets/${id}`,
    name: upload.name,
    label: null,
    content_type: upload.contentType,
    size: upload.size,
    digest: null,
    state: 'uploaded',
    download_count: 0,
    uploader: toUser(call, call.owner),
    browser_download_url: `${call.origin}/${call.repoName}/releases/download/${release.tag_name}/${upload.name}`,
    created_at: fixedTimestamp,
    updated_at: fixedTimestamp,
  };
}
