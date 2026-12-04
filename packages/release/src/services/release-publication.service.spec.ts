import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  GithubGitHost,
  GitTagService,
  type IReviewRequest,
  ReviewRequestState,
} from '@stainlex/repo';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GithubFakeClient } from '../../../../test/support/github-fake-client.mjs';
import type { IScriptedGithubApi } from '../../../../test/support/interfaces/i-scripted-github-api.js';
import { startScriptedGithubApi } from '../../../../test/support/scripted-github-api.mjs';
import { observedChangelogSections } from '../constants/changelog.constant.js';
import { defaultReleaseFileFormat } from '../constants/release-files.constant.js';
import { titleVersionPlaceholder } from '../constants/release-pull-request.constant.js';
import { VersioningStrategy } from '../enums/versioning-strategy.enum.js';
import type { IReleaseConfig } from '../interfaces/i-release-config.js';
import type { IReleasePublicationRequest } from '../interfaces/i-release-publication-request.js';
import { ReleasePublicationService } from './release-publication.service.js';
import { ReleaseTitleService } from './release-title.service.js';
import { gitExecutable, SpawnProcessRunner } from './spawn-process-runner.spec-support.js';
import { VersionRulesService } from './version-rules.service.js';

const config: IReleaseConfig = {
  schema: 'https://example.invalid/schema.json',
  includeVInTag: true,
  includeComponentInTag: false,
  versioning: VersioningStrategy.prerelease,
  prerelease: true,
  bumpMinorPreMajor: true,
  bumpPatchForMinorPreMajor: false,
  pullRequestHeader: 'Automated Release PR',
  pullRequestTitlePattern: `release: ${titleVersionPlaceholder}`,
  changelogSections: observedChangelogSections,
  releaseType: 'go',
  extraFiles: [],
  format: defaultReleaseFileFormat,
};

const changelog = [
  '# Changelog',
  '',
  '## 1.3.0 (2026-11-14)',
  '',
  '### Features',
  '',
  '* a feat change',
  '',
  '',
  '## 1.2.3 (2026-11-01)',
  '',
  '### Bug Fixes',
  '',
  '* old',
  '',
].join('\n');

const mergedRequest: IReviewRequest = {
  id: '1',
  url: null,
  head: 'release-please--branches--main--changes--next',
  base: 'main',
  title: 'release: 1.3.0',
  body: '',
  reviewers: [],
  state: ReviewRequestState.merged,
  headCommit: null,
  createdAt: null,
};

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-release-publication-'));
const isolatedEnvironment: Readonly<Record<string, string>> = {
  GIT_AUTHOR_NAME: 'stainlex',
  GIT_AUTHOR_EMAIL: 'stainlex@stainlex.invalid',
  GIT_COMMITTER_NAME: 'stainlex',
  GIT_COMMITTER_EMAIL: 'stainlex@stainlex.invalid',
};

/** Runs one setup git command under an isolated environment: no `PATH`, no global config. */
function git(cwd: string, gitArguments: readonly string[]): string {
  const child = spawnSync(gitExecutable, gitArguments, {
    cwd,
    env: isolatedEnvironment,
    encoding: 'utf8',
  });
  expect(child.status, child.stderr).toBe(0);
  return child.stdout.trim();
}

let repositoryCount = 0;

/** A bare remote and a clone of it with the release commit pushed to `main`. */
function createRepository(): { clonePath: string; remotePath: string; commit: string } {
  repositoryCount += 1;
  const remotePath = join(scratchDirectory, `remote-${String(repositoryCount)}.git`);
  const clonePath = join(scratchDirectory, `clone-${String(repositoryCount)}`);
  mkdirSync(remotePath);
  mkdirSync(clonePath);
  git(remotePath, ['init', '--quiet', '--bare', '--initial-branch=main']);
  git(clonePath, ['init', '--quiet', '--initial-branch=main']);
  writeFileSync(join(clonePath, 'CHANGELOG.md'), changelog);
  git(clonePath, ['add', '--all']);
  git(clonePath, ['commit', '--quiet', '-m', 'release: 1.3.0']);
  git(clonePath, ['remote', 'add', 'origin', remotePath]);
  git(clonePath, ['push', '--quiet', 'origin', 'main']);
  return { clonePath, remotePath, commit: git(clonePath, ['rev-parse', 'HEAD']) };
}

const fake = new GithubFakeClient();
const repoPath = '/repos/o/r';
let api: IScriptedGithubApi;
let service: ReleasePublicationService;
let remotePath: string;
let baseRequest: IReleasePublicationRequest;

beforeEach(async () => {
  api = await startScriptedGithubApi();
  fake.api = api;
  const host = new GithubGitHost({
    owner: 'o',
    repository: 'r',
    tokenInput: 'input-token',
    environmentToken: undefined,
    apiBaseUrl: api.origin,
    uploadBaseUrl: api.origin,
  });
  service = new ReleasePublicationService(
    host,
    new GitTagService(new SpawnProcessRunner(), gitExecutable),
    new ReleaseTitleService(new VersionRulesService()),
  );
  const repository = createRepository();
  remotePath = repository.remotePath;
  baseRequest = {
    mergedRequest,
    config,
    repositoryPath: repository.clonePath,
    remote: 'origin',
    releaseCommit: repository.commit,
    changelog,
    prerelease: true,
    assets: [
      { name: 'sdk.tgz', contentType: 'application/gzip', bytes: new Uint8Array([1, 2, 3]) },
      { name: 'sdk.zip', contentType: 'application/zip', bytes: new Uint8Array([4, 5]) },
    ],
  };
});

afterEach(async () => {
  await fake.stop();
});

afterAll(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

const listRemoteTags = (): string =>
  git(remotePath, ['for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/tags']);

const countWrites = (): number =>
  api.listRecordedRequests().filter((request) => request.method !== 'GET').length;

describe('ReleasePublicationService', () => {
  it('tags the release commit and creates one release with the section, the flag and the assets', async () => {
    const outcome = await service.publish(baseRequest);

    expect(outcome).toEqual({
      version: '1.3.0',
      tag: 'v1.3.0',
      isTagPushed: true,
      isReleaseCreated: true,
      uploadedAssetNames: ['sdk.tgz', 'sdk.zip'],
    });
    expect(listRemoteTags()).toBe(`v1.3.0 ${baseRequest.releaseCommit}`);
    const releases = api.listReleases('o', 'r');
    expect(releases).toHaveLength(1);
    expect(releases[0]).toMatchObject({
      tag_name: 'v1.3.0',
      name: 'v1.3.0',
      prerelease: true,
      body: '## 1.3.0 (2026-11-14)\n\n### Features\n\n* a feat change',
    });
    expect(releases[0]?.assets.map((asset) => asset.name)).toEqual(['sdk.tgz', 'sdk.zip']);
  });

  it('records zero writes on a second run', async () => {
    await service.publish(baseRequest);
    const writesAfterFirst = countWrites();

    const outcome = await service.publish(baseRequest);

    expect(outcome).toEqual({
      version: '1.3.0',
      tag: 'v1.3.0',
      isTagPushed: false,
      isReleaseCreated: false,
      uploadedAssetNames: [],
    });
    expect(countWrites()).toBe(writesAfterFirst);
    expect(api.listReleases('o', 'r')).toHaveLength(1);
  });

  it('a rerun after a failed release creates only the release', async () => {
    api.scriptFailure({
      method: 'POST',
      path: `${repoPath}/releases`,
      status: 500,
      message: 'Server Error',
    });

    await expect(service.publish(baseRequest)).rejects.toThrow();
    expect(listRemoteTags()).toBe(`v1.3.0 ${baseRequest.releaseCommit}`);
    expect(api.listReleases('o', 'r')).toHaveLength(0);

    const outcome = await service.publish(baseRequest);

    expect(outcome.isTagPushed).toBe(false);
    expect(outcome.isReleaseCreated).toBe(true);
    expect(listRemoteTags()).toBe(`v1.3.0 ${baseRequest.releaseCommit}`);
    expect(api.listReleases('o', 'r')).toHaveLength(1);
  });

  it('completes the assets a failed upload left out, on the rerun', async () => {
    api.scriptFailure({
      method: 'POST',
      path: `${repoPath}/releases/1/assets`,
      status: 500,
      message: 'Server Error',
    });
    await service.publish(baseRequest).catch(() => undefined);

    const outcome = await service.publish(baseRequest);

    expect(outcome.isReleaseCreated).toBe(false);
    expect(outcome.uploadedAssetNames).toEqual(['sdk.tgz', 'sdk.zip']);
    expect(api.listReleases('o', 'r')[0]?.assets).toHaveLength(2);
  });

  it('leaves the v off the tag when include-v-in-tag is false, and marks no pre-release when told not to', async () => {
    await service.publish({
      ...baseRequest,
      config: { ...config, includeVInTag: false },
      prerelease: false,
    });

    expect(listRemoteTags()).toBe(`1.3.0 ${baseRequest.releaseCommit}`);
    expect(api.listReleases('o', 'r')[0]).toMatchObject({ tag_name: '1.3.0', prerelease: false });
  });

  it('releases the version a person put in the merged title', async () => {
    const edited = `${changelog}\n## 2.0.0-beta.1 (2026-11-15)\n\n* edited\n`;

    const outcome = await service.publish({
      ...baseRequest,
      changelog: edited,
      mergedRequest: { ...mergedRequest, title: 'release: 2.0.0-beta.1' },
    });

    expect(outcome.tag).toBe('v2.0.0-beta.1');
    expect(api.listReleases('o', 'r')[0]?.body).toBe('## 2.0.0-beta.1 (2026-11-15)\n\n* edited');
  });

  it('refuses a PR that is not merged, writing nothing', async () => {
    await expect(
      service.publish({
        ...baseRequest,
        mergedRequest: { ...mergedRequest, state: ReviewRequestState.open },
      }),
    ).rejects.toThrow('it is open, not merged');
    expect(listRemoteTags()).toBe('');
    expect(countWrites()).toBe(0);
  });

  it('refuses a title with no version and a changelog with no section for it', async () => {
    await expect(
      service.publish({ ...baseRequest, mergedRequest: { ...mergedRequest, title: 'chore: x' } }),
    ).rejects.toThrow('its title has no semantic version');
    await expect(service.publish({ ...baseRequest, changelog: '# Changelog\n' })).rejects.toThrow(
      'CHANGELOG.md has no section for 1.3.0',
    );
    expect(listRemoteTags()).toBe('');
  });

  it('never moves a tag the remote holds at another commit', async () => {
    git(baseRequest.repositoryPath, ['commit', '--quiet', '--allow-empty', '-m', 'later']);
    const later = git(baseRequest.repositoryPath, ['rev-parse', 'HEAD']);
    git(baseRequest.repositoryPath, ['push', '--quiet', 'origin', `${later}:refs/tags/v1.3.0`]);

    await expect(service.publish(baseRequest)).rejects.toThrow('never moves a tag');
    expect(listRemoteTags()).toBe(`v1.3.0 ${later}`);
    expect(api.listReleases('o', 'r')).toHaveLength(0);
  });
});
