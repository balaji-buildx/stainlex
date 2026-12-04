import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ReviewRequestState } from '../enums/review-request-state.enum.js';
import { ReviewRequestNotFoundException } from '../exceptions/review-request-not-found.exception.js';
import type { IReviewRequestDraft } from '../interfaces/i-review-request-draft.js';
import { createRepository, git } from './git-fixture.spec-support.js';
import { LocalGitHost } from './local.git-host.js';

const draft: IReviewRequestDraft = {
  head: 'generated--merge-conflict',
  base: 'integrated--merge-conflict',
  title: 'Resolve the merge conflict',
  body: 'Merge it by hand.',
};

let scratchDirectory: string;
let repositoryPath: string;
let printed: string[];
let host: LocalGitHost;

beforeEach(() => {
  scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-local-host-'));
  repositoryPath = createRepository(scratchDirectory, 'repo', 'main', [['a.txt', 'a\n']]);
  git(repositoryPath, ['branch', draft.head]);
  git(repositoryPath, ['branch', draft.base]);
  printed = [];
  host = new LocalGitHost((line) => printed.push(line));
});

afterEach(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

describe('LocalGitHost review requests', () => {
  it('leaves both branches and prints their names when it opens a request', async () => {
    const request = await host.openReviewRequest(draft);

    const branches = git(repositoryPath, ['branch', '--list']);
    expect(branches).toContain(draft.head);
    expect(branches).toContain(draft.base);
    expect(printed.join('\n')).toContain(draft.head);
    expect(printed.join('\n')).toContain(draft.base);
    expect(request.url).toBeNull();
    expect(request.createdAt).toBeNull();
    expect(await host.findReviewRequest(draft.head, draft.base)).toEqual(request);
  });

  it('says no reviewers were asked, and refuses an unknown request', async () => {
    const request = await host.openReviewRequest(draft);

    await host.requestReviewers(request.id, ['alice']);

    expect(printed.join('\n')).toContain('alice');
    await expect(host.requestReviewers('missing', ['alice'])).rejects.toBeInstanceOf(
      ReviewRequestNotFoundException,
    );
  });

  it('finds nothing before a request is opened', async () => {
    expect(await host.findReviewRequest(draft.head, draft.base)).toBeNull();
  });

  it('keeps one comment record however often a marker is upserted', async () => {
    const request = await host.openReviewRequest(draft);

    await host.upsertComment(request.id, 'stainlex:status', 'first');
    await host.upsertComment(request.id, 'stainlex:status', 'second');

    expect(host.listComments(request.id)).toEqual([
      { id: `${request.id}#stainlex:status`, marker: 'stainlex:status', body: 'second' },
    ]);
  });

  it('reads a comment back by its marker, and null for a marker never used', async () => {
    const request = await host.openReviewRequest(draft);
    const written = await host.upsertComment(request.id, 'stainlex:status', 'body');

    expect(await host.findComment(request.id, 'stainlex:status')).toEqual(written);
    expect(await host.findComment(request.id, 'stainlex:other')).toBeNull();
  });

  it('replaces the title and body on update and keeps the branches', async () => {
    const request = await host.openReviewRequest(draft);

    const updated = await host.updateReviewRequest(request.id, {
      ...draft,
      head: 'other',
      title: 'New',
      body: 'Newer',
    });

    expect(updated).toEqual({ ...request, title: 'New', body: 'Newer' });
  });

  it('closes a request, which findReviewRequest then no longer finds but listReviewRequests does', async () => {
    const request = await host.openReviewRequest(draft);

    const closed = await host.closeReviewRequest(request.id);

    expect(closed).toEqual({ ...request, state: ReviewRequestState.closed });
    expect(await host.findReviewRequest(draft.head, draft.base)).toBeNull();
    expect(await host.listReviewRequests(draft.head)).toEqual([closed]);
    await expect(host.closeReviewRequest('x')).rejects.toBeInstanceOf(
      ReviewRequestNotFoundException,
    );
  });

  it('rejects a request it never opened', async () => {
    await expect(host.updateReviewRequest('x', draft)).rejects.toBeInstanceOf(
      ReviewRequestNotFoundException,
    );
    await expect(host.upsertComment('x', 'm', 'b')).rejects.toBeInstanceOf(
      ReviewRequestNotFoundException,
    );
  });
});

describe('LocalGitHost releases', () => {
  it('finds nothing and reports that no forge is configured', async () => {
    expect(await host.findRelease()).toBeNull();
    expect(
      await host.createRelease({ tag: 'v1.0.0', name: 'v1.0.0', body: '', prerelease: false }),
    ).toBeNull();
    await host.uploadAsset('r', {
      name: 'a.tgz',
      contentType: 'application/gzip',
      bytes: new Uint8Array(),
    });

    expect(printed).toHaveLength(2);
    expect(printed.every((line) => line.includes('No forge is configured'))).toBe(true);
  });
});
