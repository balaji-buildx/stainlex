import { afterEach, describe, expect, it } from 'vitest';

import type {
  IGithubIssueComment,
  IGithubPull,
  IGithubRelease,
  IGithubReleaseAsset,
  IScriptedGithubApi,
} from './interfaces/i-scripted-github-api.js';
import {
  assertLoopbackBaseUrl,
  ScriptedGithubApiError,
  startScriptedGithubApi,
} from './scripted-github-api.mts';

const jsonHeaders = { 'content-type': 'application/json' };

describe('the scripted GitHub API', () => {
  let api: IScriptedGithubApi | undefined;

  afterEach(async () => {
    await api?.stop();
    api = undefined;
  });

  /**
   * Starts the fake for one test.
   *
   * @returns the running fake.
   */
  async function start(): Promise<IScriptedGithubApi> {
    api = await startScriptedGithubApi();
    return api;
  }

  /**
   * Sends a JSON request to the fake.
   *
   * @param method - the HTTP method.
   * @param path - the path and query.
   * @param body - the JSON body, when there is one.
   * @returns the response.
   */
  async function send(method: string, path: string, body?: object): Promise<Response> {
    const running = api ?? (await start());
    return fetch(`${running.origin}${path}`, {
      method,
      headers: jsonHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  it('binds to the loopback address', async () => {
    const running = await start();

    expect(running.origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  });

  it('lists a created pull request, and filters by head and state', async () => {
    const created = await send('POST', '/repos/o/r/pulls', {
      title: 'Regenerate',
      head: 'codegen/next',
      base: 'next',
      body: 'notes',
    });
    const listed = await fetch(`${api?.origin}/repos/o/r/pulls?head=o:codegen/next`);
    const closed = await fetch(`${api?.origin}/repos/o/r/pulls?state=closed`);

    expect(created.status).toBe(201);
    const pulls = (await listed.json()) as IGithubPull[];
    expect(pulls.map((pull) => [pull.number, pull.title, pull.base.ref])).toEqual([
      [1, 'Regenerate', 'next'],
    ]);
    expect(await closed.json()).toEqual([]);
  });

  it('refuses a second open pull request for the same head and base, and a missing head', async () => {
    const body = { title: 't', head: 'a', base: 'b' };
    await send('POST', '/repos/o/r/pulls', body);
    const duplicate = await send('POST', '/repos/o/r/pulls', body);
    const headless = await send('POST', '/repos/o/r/pulls', { title: 't', base: 'd' });

    expect(duplicate.status).toBe(422);
    expect(headless.status).toBe(422);
  });

  it('updates a pull request in place and requests reviewers without duplicates', async () => {
    await send('POST', '/repos/o/r/pulls', { title: 't', head: 'a', base: 'b' });
    const updated = await send('PATCH', '/repos/o/r/pulls/1', { title: 'new', state: 'closed' });
    await send('POST', '/repos/o/r/pulls/1/requested_reviewers', { reviewers: ['ann'] });
    const reviewed = await send('POST', '/repos/o/r/pulls/1/requested_reviewers', {
      reviewers: ['ann', 'bob'],
      team_reviewers: ['core'],
    });

    expect(updated.status).toBe(200);
    const pull = (await reviewed.json()) as IGithubPull;
    expect(pull).toMatchObject({ title: 'new', state: 'closed' });
    expect(pull.requested_reviewers.map((user) => user.login)).toEqual(['ann', 'bob']);
    expect(pull.requested_teams.map((team) => team.slug)).toEqual(['core']);
    expect((await send('PATCH', '/repos/o/r/pulls/9', {})).status).toBe(404);
  });

  it('merges a pull request, then lists it as associated with its merge commit', async () => {
    await send('POST', '/repos/o/r/pulls', { title: 'Spec', head: 'spec', base: 'main' });
    api?.mergePull('o', 'r', 1, 'm'.repeat(40));

    const listed = await send('GET', `/repos/o/r/commits/${'m'.repeat(40)}/pulls`);
    const other = await send('GET', `/repos/o/r/commits/${'a'.repeat(40)}/pulls`);

    const [pull] = (await listed.json()) as IGithubPull[];
    expect([pull?.number, pull?.state, pull?.merged, pull?.merge_commit_sha]).toEqual([
      1,
      'closed',
      true,
      'm'.repeat(40),
    ]);
    expect(pull?.merged_at).not.toBeNull();
    expect(await other.json()).toEqual([]);
  });

  it('writes a comment as the user its bearer token is mapped to, a bot as a Bot, and keeps the author through an edit', async () => {
    const running = await start();
    running.authenticateAs('bot-token', 'github-actions[bot]');
    const created = await fetch(`${running.origin}/repos/o/r/issues/1/comments`, {
      method: 'POST',
      headers: { ...jsonHeaders, authorization: 'Bearer bot-token' },
      body: JSON.stringify({ body: 'v1' }),
    });
    const { id } = (await created.json()) as IGithubIssueComment;
    await send('PATCH', `/repos/o/r/issues/comments/${String(id)}`, { body: 'edited' });
    await send('POST', '/repos/o/r/issues/1/comments', { body: 'a person' });

    expect(
      running.listComments('o', 'r', 1).map(({ body, user }) => [body, user.login, user.type]),
    ).toEqual([
      ['edited', 'github-actions[bot]', 'Bot'],
      ['a person', 'o', 'User'],
    ]);
  });

  it('replaces a comment in place when it is updated', async () => {
    const first = await send('POST', '/repos/o/r/issues/1/comments', { body: 'v1' });
    const { id } = (await first.json()) as IGithubIssueComment;
    const updated = await send('PATCH', `/repos/o/r/issues/comments/${id}`, { body: 'v2' });
    const listed = await send('GET', '/repos/o/r/issues/1/comments');

    expect(updated.status).toBe(200);
    expect(((await listed.json()) as IGithubIssueComment[]).map((c) => [c.id, c.body])).toEqual([
      [id, 'v2'],
    ]);
    expect((await send('PATCH', '/repos/o/r/issues/comments/999', { body: 'x' })).status).toBe(404);
  });

  it('pages a list with a link header', async () => {
    for (const body of ['a', 'b', 'c']) {
      await send('POST', '/repos/o/r/issues/1/comments', { body });
    }
    const firstPage = await send('GET', '/repos/o/r/issues/1/comments?per_page=2');
    const secondPage = await send('GET', '/repos/o/r/issues/1/comments?per_page=2&page=2');

    expect(firstPage.headers.get('link')).toContain('page=2');
    expect(((await firstPage.json()) as IGithubIssueComment[]).map((c) => c.body)).toEqual([
      'a',
      'b',
    ]);
    expect(secondPage.headers.get('link')).toBeNull();
    expect(((await secondPage.json()) as IGithubIssueComment[]).map((c) => c.body)).toEqual(['c']);
  });

  it('creates a release, finds it by tag, and takes an asset upload', async () => {
    const missing = await send('GET', '/repos/o/r/releases/tags/v1.0.0');
    const created = await send('POST', '/repos/o/r/releases', { tag_name: 'v1.0.0', name: 'v1' });
    const release = (await created.json()) as IGithubRelease;
    const upload = await fetch(
      `${api?.origin}/repos/o/r/releases/${release.id}/assets?name=sdk.tgz`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/gzip' },
        body: 'bytes',
      },
    );
    const found = await send('GET', '/repos/o/r/releases/tags/v1.0.0');
    const duplicateTag = await send('POST', '/repos/o/r/releases', { tag_name: 'v1.0.0' });

    expect(missing.status).toBe(404);
    expect(release.upload_url).toContain(`/releases/${release.id}/assets`);
    expect(upload.status).toBe(201);
    expect((await upload.json()) as IGithubReleaseAsset).toMatchObject({
      name: 'sdk.tgz',
      size: 5,
    });
    expect(((await found.json()) as IGithubRelease).assets.map((asset) => asset.name)).toEqual([
      'sdk.tgz',
    ]);
    expect(duplicateTag.status).toBe(422);
  });

  it('answers a scripted failure once, then serves the route again', async () => {
    const running = await start();
    running.scriptFailure({
      method: 'POST',
      path: '/repos/o/r/pulls',
      status: 422,
      message: 'Validation Failed',
    });
    const body = { title: 't', head: 'a', base: 'b' };

    const failed = await send('POST', '/repos/o/r/pulls', body);
    const served = await send('POST', '/repos/o/r/pulls', body);

    expect([failed.status, served.status]).toEqual([422, 201]);
  });

  it('records every request, with its body and headers', async () => {
    await send('POST', '/repos/o/r/issues/2/comments?x=1', { body: 'hi' });

    expect(api?.listRecordedRequests()).toMatchObject([
      {
        method: 'POST',
        path: '/repos/o/r/issues/2/comments',
        rawQuery: 'x=1',
        bodyText: '{"body":"hi"}',
        headers: { 'content-type': 'application/json' },
        isUnscripted: false,
      },
    ]);
  });

  it('fails the test loudly on a request to an unscripted route', async () => {
    const response = await send('DELETE', '/repos/o/r/pulls/1');
    const running = api;

    expect(response.status).toBe(501);
    await expect(running?.stop()).rejects.toThrow(/DELETE \/repos\/o\/r\/pulls\/1/);
    api = undefined;
  });

  it('closes on stop, and stop can be called twice', async () => {
    const running = await start();
    await running.stop();
    await running.stop();

    await expect(fetch(`${running.origin}/repos/o/r/pulls`)).rejects.toThrow();
    api = undefined;
  });
});

describe('assertLoopbackBaseUrl', () => {
  it('accepts the loopback address', () => {
    expect(() => {
      assertLoopbackBaseUrl('http://127.0.0.1:4010');
    }).not.toThrow();
  });

  it.each(['https://api.github.com', 'http://localhost:4010', 'http://example.test', 'nope'])(
    'refuses %s',
    (baseUrl) => {
      expect(() => {
        assertLoopbackBaseUrl(baseUrl);
      }).toThrow(ScriptedGithubApiError);
    },
  );
});
