import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { IScriptedGitlabApi } from '../../../../test/support/interfaces/i-scripted-gitlab-api.js';
import {
  assertLoopbackGitlabUrl,
  startScriptedGitlabApi,
} from '../../../../test/support/scripted-gitlab-api.mjs';
import { gitlabNotesPageSize, gitlabTreePageSize } from '../constants/gitlab-api.constant.js';
import { ReviewRequestState } from '../enums/review-request-state.enum.js';
import { ForgeRequestFailedException } from '../exceptions/forge-request-failed.exception.js';
import { ForgeReviewerNotFoundException } from '../exceptions/forge-reviewer-not-found.exception.js';
import { ForgeTokenMissingException } from '../exceptions/forge-token-missing.exception.js';
import type { IGitlabHostSettings } from '../interfaces/i-gitlab-host-settings.js';
import type { IReviewRequestDraft } from '../interfaces/i-review-request-draft.js';
import { GitlabReviewRequestHost } from './gitlab.review-request-host.js';

const draft: IReviewRequestDraft = {
  head: 'generated--merge-conflict',
  base: 'integrated--merge-conflict',
  title: 'Resolve the merge conflict',
  body: 'Merge it by hand.',
};
const marker = 'stainlex:conflict-status';
const projectPath = 'acme/sdk';
const projectRoute = '/api/v4/projects/acme%2Fsdk';

let api: IScriptedGitlabApi;
let settings: IGitlabHostSettings;
let host: GitlabReviewRequestHost;

/**
 * Writes a note the way a person would, straight to the fake.
 *
 * @param iid - the merge request's `iid`.
 * @param body - the note's text.
 */
async function writePersonNote(iid: number, body: string): Promise<void> {
  await fetch(`${api.origin}${projectRoute}/merge_requests/${String(iid)}/notes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ body }),
  });
}

beforeEach(async () => {
  api = await startScriptedGitlabApi();
  const apiBaseUrl = `${api.origin}/api/v4`;
  assertLoopbackGitlabUrl(apiBaseUrl);
  settings = { projectPath, tokenInput: 'input-token', environmentToken: undefined, apiBaseUrl };
  host = new GitlabReviewRequestHost(settings);
});

afterEach(async () => {
  await api.stop();
});

describe('GitlabReviewRequestHost merge requests', () => {
  it('opens a merge request, finds it and updates its title and body', async () => {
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
      body: draft.body,
      url: `${api.origin}/${projectPath}/-/merge_requests/1`,
      createdAt: new Date(Date.UTC(1970, 0, 1)),
    });
    expect(found).toEqual(opened);
    expect(updated).toMatchObject({ id: '1', title: 'Resolved', body: 'Done.' });
    expect(api.listMergeRequests(projectPath)).toHaveLength(1);
  });

  it('closes a merge request, which findReviewRequest then no longer finds', async () => {
    const opened = await host.openReviewRequest(draft);

    const closed = await host.closeReviewRequest(opened.id);

    expect(closed).toMatchObject({ id: '1', state: ReviewRequestState.closed });
    expect(api.listMergeRequests(projectPath)[0]?.state).toBe('closed');
    expect(await host.findReviewRequest(draft.head, draft.base)).toBeNull();
    expect((await host.listReviewRequests(draft.head)).map((request) => request.state)).toEqual([
      ReviewRequestState.closed,
    ]);
  });

  it('finds only the request between the two branches asked for', async () => {
    await host.openReviewRequest(draft);

    expect(await host.findReviewRequest(draft.head, 'main')).toBeNull();
    expect(await host.findReviewRequest('other', draft.base)).toBeNull();
  });

  it('adds reviewers by user name and keeps the ones already there', async () => {
    const alice = api.seedUser('alice');
    const bob = api.seedUser('bob');
    const opened = await host.openReviewRequest(draft);

    await host.requestReviewers(opened.id, ['alice']);
    await host.requestReviewers(opened.id, ['bob', 'alice']);

    expect(api.listMergeRequests(projectPath)[0]?.reviewers).toEqual([alice, bob]);
    expect((await host.findReviewRequest(draft.head, draft.base))?.reviewers).toEqual([
      'alice',
      'bob',
    ]);
  });

  it('raises ForgeReviewerNotFoundException for a user name no account has', async () => {
    const opened = await host.openReviewRequest(draft);

    const failure = await host
      .requestReviewers(opened.id, ['nobody'])
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ForgeReviewerNotFoundException);
    expect(failure).toMatchObject({ code: 'forgeReviewerNotFound', exitCode: 2 });
  });

  it('sends nothing when no reviewer is asked for', async () => {
    await host.requestReviewers('1', []);

    expect(api.listRecordedRequests()).toHaveLength(0);
  });

  it('raises ForgeRequestFailedException naming method, route and status on an error answer', async () => {
    api.scriptFailure({
      method: 'POST',
      path: `${projectRoute}/merge_requests`,
      status: 409,
      message: 'Another open merge request already exists',
    });

    const failure = await host.openReviewRequest(draft).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ForgeRequestFailedException);
    expect(failure).toMatchObject({
      code: 'forgeRequestFailed',
      exitCode: 1,
      method: 'POST',
      route: '/projects/acme%2Fsdk/merge_requests',
      status: 409,
      message:
        'The forge request POST /projects/acme%2Fsdk/merge_requests failed with status 409: Another open merge request already exists',
    });
  });
});

describe('GitlabReviewRequestHost notes', () => {
  it('keeps one note however often a marker is upserted, and updates it in place', async () => {
    const opened = await host.openReviewRequest(draft);

    const first = await host.upsertComment(opened.id, marker, 'first');
    const second = await host.upsertComment(opened.id, marker, 'second');

    const notes = api.listNotes(projectPath, 1);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.body).toBe(`<!-- ${marker} -->\nsecond`);
    expect(second).toEqual({ id: first.id, marker, body: 'second' });
  });

  it('leaves another marker and a person note alone', async () => {
    const opened = await host.openReviewRequest(draft);
    await writePersonNote(1, 'a person wrote this');

    await host.upsertComment(opened.id, marker, 'one');
    await host.upsertComment(opened.id, 'stainlex:other', 'two');
    await host.upsertComment(opened.id, marker, 'one again');

    expect(api.listNotes(projectPath, 1).map((note) => note.body)).toEqual([
      'a person wrote this',
      `<!-- ${marker} -->\none again`,
      '<!-- stainlex:other -->\ntwo',
    ]);
  });

  it('finds a marked note that is past the first page', async () => {
    const opened = await host.openReviewRequest(draft);
    await host.upsertComment(opened.id, marker, 'first');
    for (let index = 0; index <= gitlabNotesPageSize; index += 1) {
      await writePersonNote(1, `noise ${String(index)}`);
    }

    await host.upsertComment(opened.id, marker, 'second');

    const marked = api.listNotes(projectPath, 1).filter((note) => note.body.startsWith('<!--'));
    expect(marked).toHaveLength(1);
    expect(marked[0]?.body).toBe(`<!-- ${marker} -->\nsecond`);
  });

  it('reads a marked note back without the marker line, and null when there is none', async () => {
    const opened = await host.openReviewRequest(draft);
    expect(await host.findComment(opened.id, marker)).toBeNull();
    await writePersonNote(1, 'a person wrote this');

    const written = await host.upsertComment(opened.id, marker, 'first\nsecond line');

    expect(await host.findComment(opened.id, marker)).toEqual(written);
    expect(await host.findComment(opened.id, 'stainlex:other')).toBeNull();
  });
});

describe('GitlabReviewRequestHost file listing', () => {
  it('lists every file at a revision, page after page, and no directory', async () => {
    const files = Array.from(
      { length: gitlabTreePageSize + 20 },
      (_unused, index) => `pkg/${String(index).padStart(3, '0')}/version.py`,
    );
    api.seedTree(projectPath, 'main', files);

    await expect(host.listFiles('main')).resolves.toEqual(files);
    const listings = api
      .listRecordedRequests()
      .filter(({ path }) => path === `${projectRoute}/repository/tree`);
    expect(listings.map(({ rawQuery }) => new URLSearchParams(rawQuery).get('page'))).toEqual([
      '1',
      '2',
      '3',
    ]);
    expect(new URLSearchParams(listings[0]?.rawQuery).get('recursive')).toBe('true');
  });

  it('raises ForgeRequestFailedException for a ref the forge does not know', async () => {
    await expect(host.listFiles('absent')).rejects.toThrow(ForgeRequestFailedException);
  });
});

describe('GitlabReviewRequestHost token', () => {
  it('sends the input token in the PRIVATE-TOKEN header', async () => {
    await host.findReviewRequest(draft.head, draft.base);

    expect(api.listRecordedRequests()[0]?.headers['private-token']).toBe('input-token');
  });

  it('falls back to the environment token when the input is empty', async () => {
    const fallbackHost = new GitlabReviewRequestHost({
      ...settings,
      tokenInput: '',
      environmentToken: 'env-token',
    });

    await fallbackHost.findReviewRequest(draft.head, draft.base);

    expect(api.listRecordedRequests()[0]?.headers['private-token']).toBe('env-token');
  });

  it('raises ForgeTokenMissingException with exit 2 and sends no request when no token is set', async () => {
    const tokenlessHost = new GitlabReviewRequestHost({ ...settings, tokenInput: undefined });

    const failure = await tokenlessHost
      .findReviewRequest(draft.head, draft.base)
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ForgeTokenMissingException);
    expect(failure).toMatchObject({
      code: 'forgeTokenMissing',
      exitCode: 2,
      forge: 'GitLab',
      environmentVariable: 'GITLAB_TOKEN',
    });
    expect(api.listRecordedRequests()).toHaveLength(0);
  });
});
