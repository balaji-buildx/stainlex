import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ReleaseModeRefusedException } from '../exceptions/release-mode-refused.exception.js';
import type { IReleaseEvent } from '../interfaces/i-release-event.js';
import { releaseHead, ReleaseModeFixture } from './release-mode.spec-support.js';
import { git } from './sync-mode.spec-support.js';

const pushToNext: IReleaseEvent = { ref: 'refs/heads/next' };

/** The `pull_request` event of the release PR, as GitHub sends it after an action on it. */
function releasePullRequestEvent(
  action: string,
  title: string,
  merge: string | null,
  changedTitle?: string,
): IReleaseEvent {
  return {
    action,
    ...(changedTitle === undefined ? {} : { changes: { title: { from: changedTitle } } }),
    pull_request: {
      number: 1,
      title,
      body: '',
      merged: merge !== null,
      merge_commit_sha: merge,
      head: { ref: releaseHead, sha: 'a'.repeat(40), repo: { full_name: 'o/r' } },
      base: { ref: 'main', sha: 'b'.repeat(40), repo: { full_name: 'o/r' } },
    },
  };
}

describe('the action release mode', () => {
  const fixture = new ReleaseModeFixture();

  beforeEach(async () => {
    await fixture.start();
  });

  afterEach(async () => {
    await fixture.stop();
  });

  it('opens the release PR on a push to next, with its files on the head branch, and writes nothing on a repeat', async () => {
    const outcome = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(pushToNext),
    );

    expect(outcome.error).toBeNull();
    expect(outcome.diagnostics.map((finding) => `${finding.code} ${finding.severity}`)).toEqual([
      'Release/PlannedFromCommitMissing warning',
    ]);
    const pulls = fixture.api.listPulls('o', 'r');
    expect(pulls).toHaveLength(1);
    expect(pulls[0]?.body).toContain(`planned-from ${fixture.readRemoteTip('next')} -->`);
    expect(pulls[0]).toMatchObject({
      title: 'release: 1.3.0',
      head: { ref: releaseHead },
      base: { ref: 'main' },
    });
    expect(pulls[0]?.requested_reviewers.map((user) => user.login)).toEqual(['alice']);
    expect(fixture.readRemote(releaseHead, 'CHANGELOG.md')).toMatch(
      /^# Changelog\n\n## 1\.3\.0 \(.*\n[\s\S]*add widgets[\s\S]*## 1\.2\.3/,
    );
    expect(fixture.readRemote(releaseHead, '.release-please-manifest.json')).toContain('1.3.0');
    expect(fixture.readRemote(releaseHead, 'internal/version.go')).toContain('"1.3.0"');
    expect(fixture.readRemote(releaseHead, 'widgets.go')).toBe('package sdk');
    const headTip = fixture.readRemoteTip(releaseHead);
    const recordedBefore = fixture.api.listRecordedRequests().length;

    await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));

    expect(fixture.listWritesSince(recordedBefore)).toEqual([]);
    expect(fixture.readRemoteTip(releaseHead)).toBe(headTip);
  });

  it('asks the break finder about the release tag against next for the target, and lists its breaks in the PR', async () => {
    fixture.breaks = [{ symbol: 'go:Client.Old', reason: 'renamed to Client.New' }];

    const outcome = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(pushToNext),
    );

    expect(outcome.error).toBeNull();
    expect(fixture.breakScopes).toHaveLength(1);
    expect(fixture.breakScopes[0]).toMatchObject({
      repositoryPath: fixture.workspace,
      baseRevision: 'v1.2.3',
      headRevision: fixture.readRemoteTip('next'),
      targetName: 'go',
      suppressionRules: [],
    });
    expect(fixture.api.listPulls('o', 'r')[0]?.body).toContain(
      '* `go:Client.Old`: renamed to Client.New',
    );
  });

  it('warns, naming the target, that detection did not run when the target has no surface reader', async () => {
    fixture.breaks = null;

    const outcome = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(pushToNext),
    );

    expect(outcome.error).toBeNull();
    const notRun = outcome.diagnostics.filter(
      (finding) => finding.code === 'Breaking/DetectionNotRun',
    );
    expect(notRun).toHaveLength(1);
    expect(notRun[0]).toMatchObject({ severity: 'warning', target: 'go' });
    expect(notRun[0]?.message).toContain('the go target');
    expect(fixture.api.listPulls('o', 'r')).toHaveLength(1);
  });

  it("detects a TypeScript target's break end to end, from the release tag against next, and bumps major", async () => {
    fixture.useDetectedBreaks();
    fixture.pushToNext('src/index.ts', 'export const version = 1;\n', 'refactor: drop create');

    const outcome = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(pushToNext),
    );

    expect(outcome.error).toBeNull();
    expect(outcome.diagnostics.map((finding) => finding.code)).not.toContain(
      'Breaking/DetectionNotRun',
    );
    const [pull] = fixture.api.listPulls('o', 'r');
    expect(pull?.title).toBe('release: 2.0.0');
    expect(pull?.body).toContain('### Detected breaking changes');
    expect(pull?.body).toContain('`typescript:create`');
  });

  it('updates the same PR when next moves, stacking a fast-forward commit on the head branch', async () => {
    await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));
    const firstTip = fixture.readRemoteTip(releaseHead);
    fixture.pushToNext('gadgets.go', 'package sdk\n', 'feat!: drop the old client');

    await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));

    expect(fixture.api.listPulls('o', 'r')).toHaveLength(1);
    expect(fixture.api.listPulls('o', 'r')[0]?.title).toBe('release: 2.0.0');
    expect(git(fixture.remote, ['rev-parse', `${releaseHead}^1`])).toBe(firstTip);
    expect(fixture.readRemote(releaseHead, 'gadgets.go')).toBe('package sdk');
  });

  it('re-renders the head branch at a version a person put in the title, and tags that version on merge', async () => {
    await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));
    await fixture.fake.send('PATCH', '/repos/o/r/pulls/1', { title: 'release: 1.3.0-beta.1' });

    const edited = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(
        releasePullRequestEvent('edited', 'release: 1.3.0-beta.1', null, 'release: 1.3.0'),
      ),
    );

    expect(edited.error).toBeNull();
    expect(edited.diagnostics.map((finding) => finding.code)).toEqual([
      'Release/PlannedFromCommitMissing',
      'Release/TitleVersionBelowComputed',
    ]);
    expect(fixture.readRemote(releaseHead, 'CHANGELOG.md')).toContain('## 1.3.0-beta.1 (');
    const merge = fixture.mergeReleasePullRequest();

    const merged = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(releasePullRequestEvent('closed', 'release: 1.3.0-beta.1', merge)),
    );

    expect(merged.error).toBeNull();
    expect(git(fixture.remote, ['rev-parse', 'refs/tags/v1.3.0-beta.1^{commit}'])).toBe(merge);
  });

  it('tags and releases a merged release PR once, with the pre-release flag and assets from the config', async () => {
    fixture.writeConfig(
      '    publish:\n      release:\n        prerelease: true\n      github:\n        release_assets:\n          - built.txt\n',
    );
    fixture.pushToNext('built.txt', 'built on next\n', 'feat: ship a built file');
    await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));
    const merge = fixture.mergeReleasePullRequest();
    const mergedEvent = releasePullRequestEvent('closed', 'release: 1.3.0', merge);

    const first = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(mergedEvent),
    );
    const recordedBefore = fixture.api.listRecordedRequests().length;
    const second = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(mergedEvent),
    );

    expect([first.error, second.error]).toEqual([null, null]);
    expect(git(fixture.remote, ['rev-parse', 'refs/tags/v1.3.0^{commit}'])).toBe(merge);
    const releases = fixture.api.listReleases('o', 'r');
    expect(releases).toHaveLength(1);
    expect(releases[0]).toMatchObject({ tag_name: 'v1.3.0', prerelease: true });
    expect(releases[0]?.assets.map((asset) => [asset.name, asset.size])).toEqual([
      ['built.txt', 'built on next\n'.length],
    ]);
    expect(releases[0]?.body).toMatch(/^## 1\.3\.0 \(/);
    expect(fixture.listWritesSince(recordedBefore)).toEqual([]);
  });

  it.each([
    ['a squash merge', 'kept', (): string => fixture.squashReleasePullRequest()],
    ['a squash merge', 'deleted', (): string => fixture.squashReleasePullRequest()],
    ['a merge commit', 'kept', (): string => fixture.mergeReleasePullRequest()],
    ['a merge commit', 'deleted', (): string => fixture.mergeReleasePullRequest()],
  ])(
    'after %s with the head branch %s, opens a next release PR that merges cleanly and lists only new commits',
    async (_case, head, merge) => {
      await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));
      const mergeCommit = merge();
      fixture.api.mergePull('o', 'r', 1, mergeCommit);
      if (head === 'deleted') {
        fixture.deleteReleaseHead();
      }
      await fixture.service.run(
        fixture.releaseInputs(),
        fixture.withEvent(releasePullRequestEvent('closed', 'release: 1.3.0', mergeCommit)),
      );
      fixture.pushToNext('widgets.go', 'package sdk // mended\n', 'fix: mend the widgets');

      const outcome = await fixture.service.run(
        fixture.releaseInputs(),
        fixture.withEvent(pushToNext),
      );

      expect(outcome).toEqual({ diagnostics: [], error: null });
      expect(fixture.isReleasePullRequestMergeable()).toBe(true);
      expect(fixture.readRemote(releaseHead, '.release-please-manifest.json')).toContain('1.3.1');
      const pulls = fixture.api.listPulls('o', 'r');
      expect(pulls.map((pull) => [pull.number, pull.state, pull.title])).toEqual([
        [1, 'closed', 'release: 1.3.0'],
        [2, 'open', 'release: 1.3.1'],
      ]);
      const changelog = fixture.readRemote(releaseHead, 'CHANGELOG.md');
      const newSection = changelog.slice(
        changelog.indexOf('## 1.3.1 ('),
        changelog.indexOf('## 1.3.0 ('),
      );
      expect(newSection).toContain('mend the widgets');
      expect(newSection).not.toContain('add widgets');
    },
  );

  it.each([
    ['a commit next does not contain', (mergeCommit: string): string => mergeCommit],
    ['a commit the clone does not hold', (): string => 'f'.repeat(40)],
  ])(
    'falls back to the tag with a Warning when the released PR records %s',
    async (_case, recorded) => {
      await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));
      const mergeCommit = fixture.mergeReleasePullRequest();
      fixture.api.mergePull('o', 'r', 1, mergeCommit);
      const body = (fixture.api.listPulls('o', 'r')[0]?.body ?? '').replace(
        /planned-from [0-9a-f]{40}/,
        `planned-from ${recorded(mergeCommit)}`,
      );
      await fixture.fake.send('PATCH', '/repos/o/r/pulls/1', { body });
      await fixture.service.run(
        fixture.releaseInputs(),
        fixture.withEvent(releasePullRequestEvent('closed', 'release: 1.3.0', mergeCommit)),
      );
      fixture.pushToNext('mend.go', 'package sdk\n', 'fix: mend the widgets');

      const outcome = await fixture.service.run(
        fixture.releaseInputs(),
        fixture.withEvent(pushToNext),
      );

      expect(outcome.error).toBeNull();
      expect(outcome.diagnostics.map((finding) => `${finding.code} ${finding.severity}`)).toEqual([
        'Release/PlannedFromCommitUnreachable warning',
      ]);
      expect(fixture.api.listPulls('o', 'r')[1]?.title).toBe('release: 1.3.1');
    },
  );

  it('refuses, naming them, commits only on the release branch, and moves no ref', async () => {
    git(fixture.seed, ['checkout', '--quiet', 'main']);
    writeFileSync(join(fixture.seed, 'hotfix.go'), 'package sdk\n');
    git(fixture.seed, ['add', '--all']);
    git(fixture.seed, ['commit', '--quiet', '-m', 'fix: hotfix straight on main']);
    git(fixture.seed, ['push', '--quiet', fixture.remote, 'main']);
    const hotfix = fixture.readRemoteTip('main');

    const outcome = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(pushToNext),
    );

    expect(outcome.error).toBeNull();
    const diverged = outcome.diagnostics.filter(
      (finding) => finding.code === 'Release/ReleaseBranchDiverged',
    );
    expect(diverged).toHaveLength(1);
    expect(diverged[0]?.severity).toBe('error');
    expect(diverged[0]?.message).toContain(`${hotfix.slice(0, 12)} fix: hotfix straight on main`);
    expect(fixture.breakScopes).toEqual([]);
    expect(fixture.listWritesSince(0)).toEqual([]);
    expect(git(fixture.remote, ['branch', '--list', releaseHead])).toBe('');
  });

  it('warns that detection did not run, and still updates the PR, when the released version has no tag', async () => {
    await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));
    fixture.api.mergePull('o', 'r', 1, fixture.mergeReleasePullRequest());
    fixture.pushToNext('mend.go', 'package sdk\n', 'fix: mend the widgets');

    const outcome = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(pushToNext),
    );

    expect(outcome.error).toBeNull();
    expect(outcome.diagnostics.map((finding) => `${finding.code} ${finding.severity}`)).toEqual([
      'Breaking/DetectionNotRun warning',
    ]);
    expect(outcome.diagnostics[0]?.message).toContain('no tag v1.3.0');
    expect(fixture.breakScopes.map((scope) => scope.baseRevision)).toEqual(['v1.2.3']);
    expect(fixture.api.listPulls('o', 'r')[1]?.title).toBe('release: 1.3.1');
  });

  it('picks the merged release PR with the greatest number when two released the same version, whatever the API order', async () => {
    await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));
    const mergeCommit = fixture.mergeReleasePullRequest();
    const recordedBody = fixture.api.listPulls('o', 'r')[0]?.body ?? '';
    await fixture.fake.send('PATCH', '/repos/o/r/pulls/1', {
      body: recordedBody.replace(/planned-from [0-9a-f]{40}/, `planned-from ${'f'.repeat(40)}`),
    });
    fixture.api.mergePull('o', 'r', 1, mergeCommit);
    await fixture.fake.send('POST', '/repos/o/r/pulls', {
      title: 'release: 1.3.0',
      head: releaseHead,
      base: 'main',
      body: recordedBody,
    });
    fixture.api.mergePull('o', 'r', 2, mergeCommit);
    git(fixture.remote, ['tag', 'v1.3.0', mergeCommit]);
    fixture.pushToNext('mend.go', 'package sdk\n', 'fix: mend the widgets');

    const outcome = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(pushToNext),
    );

    expect(outcome).toEqual({ diagnostics: [], error: null });
    expect(fixture.api.listPulls('o', 'r')[2]?.title).toBe('release: 1.3.1');
  });

  const otherMerge = releasePullRequestEvent('closed', 'feat: x', 'c'.repeat(40));

  it.each<[string, IReleaseEvent]>([
    [
      'another PR merging',
      {
        ...otherMerge,
        pull_request: otherMerge.pull_request && {
          ...otherMerge.pull_request,
          head: { ref: 'feature', sha: 'd'.repeat(40), repo: { full_name: 'o/r' } },
        },
      },
    ],
    [
      "a fork's PR whose branch has the release name, merging",
      {
        ...otherMerge,
        pull_request: otherMerge.pull_request && {
          ...otherMerge.pull_request,
          title: 'release: 9.0.0',
          head: { ref: releaseHead, sha: 'd'.repeat(40), repo: { full_name: 'mallory/r' } },
        },
      },
    ],
    ['the release PR closed unmerged', releasePullRequestEvent('closed', 'release: 1.3.0', null)],
    ['a body-only edit', releasePullRequestEvent('edited', 'release: 1.3.0', null)],
    ['a push to another branch', { ref: 'refs/heads/main' }],
  ])('does nothing for %s, and never reads the config', async (_case, event) => {
    writeFileSync(fixture.configPath, 'organization: [unclosed\n');

    const outcome = await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(event));

    expect(outcome).toEqual({ diagnostics: [], error: null });
    expect(fixture.listWritesSince(0)).toEqual([]);
    expect(git(fixture.remote, ['branch', '--list', releaseHead])).toBe('');
  });

  it('reports the Error and opens no PR when a listed extra file is missing from next', async () => {
    git(fixture.seed, ['checkout', '--quiet', 'next']);
    git(fixture.seed, ['rm', '--quiet', 'internal/version.go']);
    git(fixture.seed, ['commit', '--quiet', '-m', 'fix: drop the version file']);
    git(fixture.seed, ['push', '--quiet', fixture.remote, 'next']);

    const outcome = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(pushToNext),
    );

    expect(outcome.error).toBeNull();
    expect(outcome.diagnostics.map((finding) => `${finding.code} ${finding.severity}`)).toEqual([
      'Release/ExtraFileMissing error',
      'Release/PlannedFromCommitMissing warning',
    ]);
    expect(fixture.listWritesSince(0)).toEqual([]);
    expect(git(fixture.remote, ['branch', '--list', releaseHead])).toBe('');
  });

  it('refuses to run without config_path, and notes an input it does not use', async () => {
    const outcome = await fixture.service.run(
      fixture.releaseInputs({ config_path: '', oas_path: 'openapi.yml' }),
      fixture.withEvent(pushToNext),
    );

    expect(outcome.error).toBeInstanceOf(ReleaseModeRefusedException);
    expect(outcome.error).toMatchObject({ exitCode: 2 });
    expect(outcome.diagnostics.map((finding) => finding.code)).toEqual(['Action/InputNotUsed']);
    expect(fixture.listWritesSince(0)).toEqual([]);
  });
});

describe('the action release mode for a python SDK', () => {
  const fixture = new ReleaseModeFixture();

  beforeEach(async () => {
    fixture.releaseType = 'python';
    await fixture.start();
  });

  afterEach(async () => {
    await fixture.stop();
  });

  it('bumps every version.py in next, at any depth, in the release PR (597-R)', async () => {
    fixture.pushToNext('version.py', '__version__ = "1.2.3"\n', 'chore: root version');
    mkdirSync(join(fixture.seed, 'src', 'acme', 'internal'), { recursive: true });
    fixture.pushToNext(
      'src/acme/internal/version.py',
      '__version__ = "1.2.3"  # x-release-please-version\n',
      'chore: nested version',
    );

    const outcome = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(pushToNext),
    );

    expect(outcome.error).toBeNull();
    expect(fixture.readRemote(releaseHead, 'version.py')).toBe('__version__ = "1.3.0"');
    expect(fixture.readRemote(releaseHead, 'src/acme/internal/version.py')).toBe(
      '__version__ = "1.3.0"  # x-release-please-version',
    );
  });
});
