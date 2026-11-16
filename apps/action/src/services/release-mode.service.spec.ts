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
      head: { ref: releaseHead, sha: 'a'.repeat(40) },
      base: { ref: 'main', sha: 'b'.repeat(40) },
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
      '    publish:\n      release:\n        prerelease: true\n      github:\n        release_assets:\n          - dist.txt\n',
    );
    await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));
    const merge = fixture.mergeReleasePullRequest();
    git(fixture.workspace, ['pull', '--quiet', 'origin', 'main']);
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
    expect(releases[0]?.assets.map((asset) => asset.name)).toEqual(['dist.txt']);
    expect(releases[0]?.body).toMatch(/^## 1\.3\.0 \(/);
    expect(fixture.listWritesSince(recordedBefore)).toEqual([]);
  });

  it.each([
    ['a squash merge', (): string => fixture.squashReleasePullRequest()],
    ['a merge commit', (): string => fixture.mergeReleasePullRequest()],
  ])('lists only the commits after the released PR was planned, after %s', async (_case, merge) => {
    await fixture.service.run(fixture.releaseInputs(), fixture.withEvent(pushToNext));
    const mergeCommit = merge();
    fixture.api.mergePull('o', 'r', 1);
    await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(releasePullRequestEvent('closed', 'release: 1.3.0', mergeCommit)),
    );
    fixture.pushToNext('mend.go', 'package sdk\n', 'fix: mend the widgets');

    const outcome = await fixture.service.run(
      fixture.releaseInputs(),
      fixture.withEvent(pushToNext),
    );

    expect(outcome).toEqual({ diagnostics: [], error: null });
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
  });

  const otherMerge = releasePullRequestEvent('closed', 'feat: x', 'c'.repeat(40));

  it.each<[string, IReleaseEvent]>([
    [
      'another PR merging',
      {
        ...otherMerge,
        pull_request: otherMerge.pull_request && {
          ...otherMerge.pull_request,
          head: { ref: 'feature', sha: 'd'.repeat(40) },
        },
      },
    ],
    ['the release PR closed unmerged', releasePullRequestEvent('closed', 'release: 1.3.0', null)],
    ['a body-only edit', releasePullRequestEvent('edited', 'release: 1.3.0', null)],
    ['a push to another branch', { ref: 'refs/heads/main' }],
  ])('does nothing for %s', async (_case, event) => {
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
