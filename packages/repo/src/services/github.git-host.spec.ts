import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GithubFakeClient } from '../../../../test/support/github-fake-client.mjs';
import type { IScriptedGithubApi } from '../../../../test/support/interfaces/i-scripted-github-api.js';
import {
  assertLoopbackBaseUrl,
  startScriptedGithubApi,
} from '../../../../test/support/scripted-github-api.mjs';
import { ReviewRequestState } from '../enums/review-request-state.enum.js';
import { ForgeRequestFailedException } from '../exceptions/forge-request-failed.exception.js';
import { ForgeTokenMissingException } from '../exceptions/forge-token-missing.exception.js';
import { RepositoryTreeTruncatedException } from '../exceptions/repository-tree-truncated.exception.js';
import type { IGithubHostSettings } from '../interfaces/i-github-host-settings.js';
import type { IReviewRequestDraft } from '../interfaces/i-review-request-draft.js';
import { GithubGitHost } from './github.git-host.js';

const draft: IReviewRequestDraft = {
  head: 'generated--merge-conflict',
  base: 'integrated--merge-conflict',
  title: 'Resolve the merge conflict',
  body: 'Merge it by hand.',
};
const marker = 'stainlex:conflict-status';

const fake = new GithubFakeClient();
let api: IScriptedGithubApi;
let settings: IGithubHostSettings;
let host: GithubGitHost;

beforeEach(async () => {
  api = await startScriptedGithubApi();
  fake.api = api;
  assertLoopbackBaseUrl(api.origin);
  settings = {
    owner: 'o',
    repository: 'r',
    tokenInput: 'input-token',
    environmentToken: undefined,
    apiBaseUrl: api.origin,
    uploadBaseUrl: api.origin,
  };
  host = new GithubGitHost(settings);
});

afterEach(async () => {
  await fake.stop();
});

describe('GithubGitHost pull requests', () => {
  it("lists a branch's pull requests in every state, which findReviewRequest does not", async () => {
    expect(await host.listReviewRequests(draft.head)).toEqual([]);
    const opened = await host.openReviewRequest(draft);
    expect(await host.listReviewRequests(draft.head)).toEqual([opened]);
    expect(opened.state).toBe(ReviewRequestState.open);

    await fake.send('PATCH', '/repos/o/r/pulls/1', { state: 'closed' });

    expect(await host.findReviewRequest(draft.head, draft.base)).toBeNull();
    const listed = await host.listReviewRequests(draft.head);
    expect(listed.map((request) => request.state)).toEqual([ReviewRequestState.closed]);
    expect(await host.listReviewRequests('another-branch')).toEqual([]);
  });

  it("lists a fork's pull requests by `<owner>:<branch>`, and never the same branch of this repository", async () => {
    await host.openReviewRequest(draft);
    await fake.send('POST', '/repos/o/r/pulls', {
      title: 'From a fork',
      head: `fork-owner:${draft.head}`,
      base: draft.base,
    });

    const listed = await host.listReviewRequests(`fork-owner:${draft.head}`);

    expect(listed.map(({ id, title }) => [id, title])).toEqual([['2', 'From a fork']]);
    expect((await host.listReviewRequests(draft.head)).map(({ id }) => id)).toEqual(['1']);
  });

  it('lists the pull request whose merge made a commit, and not one whose head is at it', async () => {
    const mergeCommit = 'm'.repeat(40);
    await host.openReviewRequest(draft);
    api.mergePull('o', 'r', 1, mergeCommit);
    await fake.send('POST', '/repos/o/r/pulls', { title: 'Open', head: 'other', base: 'main' });
    api.trackBranchTips(() => mergeCommit);

    const listed = await host.listReviewRequestsMergedAs(mergeCommit);

    expect(listed.map(({ id, state, base }) => [id, state, base])).toEqual([
      ['1', ReviewRequestState.merged, draft.base],
    ]);
    expect(await host.listReviewRequestsMergedAs('a'.repeat(40))).toEqual([]);
  });

  it('opens a pull request, finds it and updates its title and body', async () => {
    expect(await host.findReviewRequest(draft.head, draft.base)).toBeNull();

    const opened = await host.openReviewRequest(draft);
    const found = await host.findReviewRequest(draft.head, draft.base);
    const updated = await host.updateReviewRequest(opened.id, {
      ...draft,
      title: 'Resolved',
      body: 'Done.',
    });

    expect(opened).toMatchObject({
      id: '1',
      head: draft.head,
      base: draft.base,
      title: draft.title,
    });
    expect(found).toEqual(opened);
    expect(updated).toMatchObject({ id: '1', title: 'Resolved', body: 'Done.' });
    expect(api.listPulls('o', 'r')).toHaveLength(1);
  });

  it('closes a pull request, which findReviewRequest then no longer finds', async () => {
    const opened = await host.openReviewRequest(draft);

    const closed = await host.closeReviewRequest(opened.id);

    expect(closed).toMatchObject({ id: '1', state: ReviewRequestState.closed });
    expect(api.listPulls('o', 'r')[0]?.state).toBe('closed');
    expect(await host.findReviewRequest(draft.head, draft.base)).toBeNull();
  });

  it('requests reviewers by login', async () => {
    const opened = await host.openReviewRequest(draft);

    await host.requestReviewers(opened.id, ['alice', 'bob']);

    expect(api.listPulls('o', 'r')[0]?.requested_reviewers.map((user) => user.login)).toEqual([
      'alice',
      'bob',
    ]);
    expect(opened.reviewers).toEqual([]);
    expect((await host.findReviewRequest(draft.head, draft.base))?.reviewers).toEqual([
      'alice',
      'bob',
    ]);
  });

  it('raises ForgeRequestFailedException naming method, route and status on a 422', async () => {
    await host.openReviewRequest(draft);

    const failure = await host.openReviewRequest(draft).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ForgeRequestFailedException);
    expect(failure).toMatchObject({
      code: 'forgeRequestFailed',
      exitCode: 1,
      method: 'POST',
      route: '/repos/o/r/pulls',
      status: 422,
    });
  });
});

describe('GithubGitHost comments', () => {
  it('keeps one comment however often a marker is upserted, and updates it in place', async () => {
    const opened = await host.openReviewRequest(draft);

    const first = await host.upsertComment(opened.id, marker, 'first');
    const second = await host.upsertComment(opened.id, marker, 'second');

    const comments = api.listComments('o', 'r', 1);
    expect(comments).toHaveLength(1);
    expect(comments[0]?.body).toBe(`<!-- ${marker} -->\nsecond`);
    expect(second).toEqual({ id: first.id, marker, body: 'second' });
  });

  it('leaves another marker and a person comment alone', async () => {
    const opened = await host.openReviewRequest(draft);
    await fake.send('POST', '/repos/o/r/issues/1/comments', { body: 'a person wrote this' });

    await host.upsertComment(opened.id, marker, 'one');
    await host.upsertComment(opened.id, 'stainlex:other', 'two');
    await host.upsertComment(opened.id, marker, 'one again');

    expect(api.listComments('o', 'r', 1).map((comment) => comment.body)).toEqual([
      'a person wrote this',
      `<!-- ${marker} -->\none again`,
      '<!-- stainlex:other -->\ntwo',
    ]);
  });

  it('finds a marked comment that is past the first page', async () => {
    const opened = await host.openReviewRequest(draft);
    for (let index = 0; index < 101; index += 1) {
      await fake.send('POST', '/repos/o/r/issues/1/comments', { body: `noise ${String(index)}` });
    }

    await host.upsertComment(opened.id, marker, 'first');
    await host.upsertComment(opened.id, marker, 'second');

    const marked = api
      .listComments('o', 'r', 1)
      .filter((comment) => comment.body.startsWith('<!--'));
    expect(marked).toHaveLength(1);
    expect(marked[0]?.body).toBe(`<!-- ${marker} -->\nsecond`);
  });

  it('reads a marked comment back as a person edited it, without the marker line, and null when there is none', async () => {
    const opened = await host.openReviewRequest(draft);
    expect(await host.findComment(opened.id, marker)).toBeNull();
    const written = await host.upsertComment(opened.id, marker, 'first');

    await fake.send('PATCH', `/repos/o/r/issues/comments/${written.id}`, {
      body: `<!-- ${marker} -->\r\nedited by a person`,
    });

    expect(await host.findComment(opened.id, marker)).toEqual({
      id: written.id,
      marker,
      body: 'edited by a person',
    });
    expect(await host.findComment(opened.id, 'stainlex:other')).toBeNull();
  });

  it('matches its author login case-insensitively', async () => {
    api.authenticateAs('input-token', 'github-actions[bot]');
    const writer = new GithubGitHost(settings);
    const opened = await writer.openReviewRequest(draft);
    await writer.upsertComment(opened.id, marker, 'the preview');
    const reader = new GithubGitHost({ ...settings, markedCommentAuthor: 'GitHub-Actions[BOT]' });

    expect((await reader.findComment(opened.id, marker))?.body).toBe('the preview');
    await reader.upsertComment(opened.id, marker, 'updated');
    expect(api.listComments('o', 'r', 1).map(({ body }) => body)).toEqual([
      `<!-- ${marker} -->
updated`,
    ]);
  });

  it('matches only the marked comments its author wrote, when it names one, leaving a planted one alone', async () => {
    api.authenticateAs('input-token', 'github-actions[bot]');
    const botHost = new GithubGitHost({ ...settings, markedCommentAuthor: 'github-actions[bot]' });
    const opened = await botHost.openReviewRequest(draft);
    await fake.send('POST', '/repos/o/r/issues/1/comments', {
      body: `<!-- ${marker} -->\nplanted`,
    });

    expect(await botHost.findComment(opened.id, marker)).toBeNull();
    await botHost.upsertComment(opened.id, marker, 'first');
    await botHost.upsertComment(opened.id, marker, 'second');

    expect(api.listComments('o', 'r', 1).map(({ body, user }) => [body, user.login])).toEqual([
      [`<!-- ${marker} -->\nplanted`, 'o'],
      [`<!-- ${marker} -->\nsecond`, 'github-actions[bot]'],
    ]);
    expect((await botHost.findComment(opened.id, marker))?.body).toBe('second');
  });
});

describe('GithubGitHost releases', () => {
  it('finds nothing for an unknown tag, creates a release and uploads an asset', async () => {
    expect(await host.findRelease('v1.0.0')).toBeNull();

    const created = await host.createRelease({
      tag: 'v1.0.0',
      name: 'v1.0.0',
      body: 'Notes.',
      prerelease: false,
    });
    await host.uploadAsset(created?.id ?? '', {
      name: 'sdk.tgz',
      contentType: 'application/gzip',
      bytes: new Uint8Array([1, 2, 3]),
    });

    expect(await host.findRelease('v1.0.0')).toEqual({ ...created, assetNames: ['sdk.tgz'] });
    const [release] = api.listReleases('o', 'r');
    expect(release?.assets).toMatchObject([
      { name: 'sdk.tgz', content_type: 'application/gzip', size: 3 },
    ]);
  });
});

describe('GithubGitHost file listing', () => {
  it('lists every file at a revision whatever its depth, and no directory', async () => {
    const commit = 'c'.repeat(40);
    api.seedTree('o', 'r', commit, {
      paths: ['README.md', 'src/acme/version.py', 'version.py'],
      isTruncated: false,
    });

    await expect(host.listFiles(commit)).resolves.toEqual([
      'README.md',
      'src/acme/version.py',
      'version.py',
    ]);
    expect(api.listRecordedRequests()[0]).toMatchObject({
      method: 'GET',
      path: `/repos/o/r/git/trees/${commit}`,
      rawQuery: 'recursive=1',
    });
  });

  it('raises RepositoryTreeTruncatedException rather than return a cut list', async () => {
    api.seedTree('o', 'r', 'main', { paths: ['version.py'], isTruncated: true });

    await expect(host.listFiles('main')).rejects.toThrow(RepositoryTreeTruncatedException);
  });

  it('raises ForgeRequestFailedException for a revision the forge does not know', async () => {
    await expect(host.listFiles('absent')).rejects.toThrow(ForgeRequestFailedException);
  });
});

describe('GithubGitHost token', () => {
  it('falls back to the environment token when the input is empty', async () => {
    const fallbackHost = new GithubGitHost({
      ...settings,
      tokenInput: '',
      environmentToken: 'env-token',
    });

    await fallbackHost.findReviewRequest(draft.head, draft.base);

    expect(api.listRecordedRequests()[0]?.headers.authorization).toBe('Bearer env-token');
  });

  it('raises ForgeTokenMissingException with exit 2 and sends no request when no token is set', async () => {
    const tokenlessHost = new GithubGitHost({ ...settings, tokenInput: undefined });

    const failure = await tokenlessHost
      .findReviewRequest(draft.head, draft.base)
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ForgeTokenMissingException);
    expect(failure).toMatchObject({ code: 'forgeTokenMissing', exitCode: 2 });
    expect(api.listRecordedRequests()).toHaveLength(0);
  });
});
