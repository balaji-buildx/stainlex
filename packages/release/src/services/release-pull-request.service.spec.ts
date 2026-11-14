import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { GithubGitHost } from '@stainlex/repo';
import { YamlSourceService } from '@stainlex/source-positions';
import type { IClock } from '@stainlex/writer-kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GithubFakeClient, repoPath } from '../../../../test/support/github-fake-client.mjs';
import type { IScriptedGithubApi } from '../../../../test/support/interfaces/i-scripted-github-api.js';
import { startScriptedGithubApi } from '../../../../test/support/scripted-github-api.mjs';
import { observedChangelogSections } from '../constants/changelog.constant.js';
import { defaultReleaseFileFormat } from '../constants/release-files.constant.js';
import { titleVersionPlaceholder } from '../constants/release-pull-request.constant.js';
import { VersioningStrategy } from '../enums/versioning-strategy.enum.js';
import type { IChangelogCommit } from '../interfaces/i-changelog-commit.js';
import type { IReleaseConfig } from '../interfaces/i-release-config.js';
import type { IReleasePullRequestSource } from '../interfaces/i-release-pull-request-source.js';
import { ChangelogWriterService } from './changelog-writer.service.js';
import { ExtraFilesUpdaterService } from './extra-files-updater.service.js';
import { ReleaseJsonService } from './release-json.service.js';
import { ReleaseManifestService } from './release-manifest.service.js';
import { ReleasePullRequestService } from './release-pull-request.service.js';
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
  extraFiles: ['internal/version.go'],
  format: defaultReleaseFileFormat,
};

const commit = (type: string, sha: string, isBreaking = false): IChangelogCommit => ({
  type,
  scope: null,
  isBreaking,
  description: `a ${type} change`,
  footers: [],
  sha: sha.repeat(40),
});

const defaultHead = 'release-please--branches--main--changes--next';
const clock: IClock = { now: () => new Date('2026-11-14T10:00:00Z') };
const json = new ReleaseJsonService();
const manifests = new ReleaseManifestService(json);

const sourceAt = (
  version: string | null,
  overrides: Partial<IReleasePullRequestSource> = {},
): IReleasePullRequestSource => ({
  config,
  manifest:
    version === null
      ? null
      : { entries: [{ path: '.', version }], format: defaultReleaseFileFormat },
  commits: [commit('feat', 'a')],
  breaks: [],
  releaseBranch: 'main',
  remoteBranches: ['main', 'next'],
  reviewers: ['alice', 'bob'],
  repositoryUrl: 'https://github.com/acme/acme-go',
  changelog: '# Changelog\n\n## 1.2.3 (2026-11-01)\n\n### Features\n\n* old\n',
  extraFiles: [
    {
      path: 'internal/version.go',
      content: 'package internal\n\nconst PackageVersion = "1.2.3" // x-release-please-version\n',
    },
  ],
  ...overrides,
});

const fake = new GithubFakeClient();
let api: IScriptedGithubApi;
let service: ReleasePullRequestService;
let collector: DiagnosticCollector;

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
  service = new ReleasePullRequestService(host, {
    versions: new VersionRulesService(),
    changelog: new ChangelogWriterService(clock),
    manifests,
    extraFiles: new ExtraFilesUpdaterService(json, new YamlSourceService()),
  });
  collector = new DiagnosticCollector(diagnosticCatalogue);
});

afterEach(async () => {
  await fake.stop();
});

/** Plans and publishes one run, as the action's release mode does around its push. */
async function runRelease(source: IReleasePullRequestSource): Promise<string | null> {
  const plan = await service.planPullRequest(source, collector);
  if (plan === null) {
    return null;
  }
  await service.publishPullRequest(plan);
  return plan.version;
}

const reviewerRequests = (): number =>
  api.listRecordedRequests().filter((request) => request.path.endsWith('/requested_reviewers'))
    .length;

/** A person edits the open release PR's title on the forge. */
async function editTitle(title: string): Promise<void> {
  await fake.send('PATCH', `${repoPath}/pulls/1`, { title });
}

describe('ReleasePullRequestService', () => {
  it('opens the PR from next to the release branch with the title, body and reviewers', async () => {
    const breaks = [{ symbol: 'go:Client.Messages.New', reason: 'the params type is renamed' }];

    const version = await runRelease(sourceAt('1.2.3', { breaks }));

    const [pull] = api.listPulls('o', 'r');
    expect(version).toBe('1.3.0');
    expect(pull?.head.ref).toBe(defaultHead);
    expect(pull?.base.ref).toBe('main');
    expect(pull?.title).toBe('release: 1.3.0');
    expect(pull?.body).toBe(
      [
        'Automated Release PR',
        '---',
        '',
        '## 1.3.0 (2026-11-14)',
        '',
        'Full Changelog: [v1.2.3...v1.3.0](https://github.com/acme/acme-go/compare/v1.2.3...v1.3.0)',
        '',
        '### Features',
        '',
        `* a feat change ([aaaaaaa](https://github.com/acme/acme-go/commit/${'a'.repeat(40)}))`,
        '',
        '### Detected breaking changes',
        '',
        '* `go:Client.Messages.New`: the params type is renamed',
        '',
        '<!-- stainlex:computed-version 1.3.0 -->',
      ].join('\n'),
    );
    expect(pull?.requested_reviewers.map((user) => user.login)).toEqual(['alice', 'bob']);
    expect(collector.list()).toEqual([]);
  });

  it('reuses an existing release-please branch for the release branch', async () => {
    const existing = 'release-please--branches--main--components--acme';

    await runRelease(sourceAt('1.2.3', { remoteBranches: ['main', 'next', existing] }));

    expect(api.listPulls('o', 'r')[0]?.head.ref).toBe(existing);
  });

  it('asks no one when codeflow.reviewers is empty', async () => {
    await runRelease(sourceAt('1.2.3', { reviewers: [] }));

    expect(reviewerRequests()).toBe(0);
  });

  it('updates the open PR on a rerun, to the newly computed version, and asks reviewers once', async () => {
    await runRelease(sourceAt('1.2.3', { commits: [commit('fix', 'b')] }));
    const version = await runRelease(
      sourceAt('1.2.3', { commits: [commit('fix', 'b'), commit('feat', 'c')] }),
    );

    expect(version).toBe('1.3.0');
    expect(api.listPulls('o', 'r')).toHaveLength(1);
    expect(api.listPulls('o', 'r')[0]?.title).toBe('release: 1.3.0');
    expect(reviewerRequests()).toBe(1);
    expect(collector.list()).toEqual([]);
  });

  it('re-renders the branch at a version a person put in the title, and keeps it on later runs', async () => {
    await runRelease(sourceAt('1.2.3'));
    await editTitle('release: 3.0.0');

    const plan = await service.planPullRequest(sourceAt('1.2.3'), collector);
    if (plan === null) {
      throw new TypeError('expected a plan');
    }
    await service.publishPullRequest(plan);
    const laterVersion = await runRelease(
      sourceAt('1.2.3', { commits: [commit('feat', 'a'), commit('fix', 'd')] }),
    );

    const files = new Map(plan.files.map((file) => [file.path, file.content]));
    expect(plan.version).toBe('3.0.0');
    expect(files.get('.release-please-manifest.json')).toBe('{\n  ".": "3.0.0"\n}');
    expect(files.get('CHANGELOG.md')).toMatch(/^# Changelog\n\n## 3\.0\.0 \(2026-11-14\)\n/);
    expect(files.get('CHANGELOG.md')).toContain('\n\n## 1.2.3 (2026-11-01)\n');
    expect(files.get('internal/version.go')).toContain('"3.0.0" // x-release-please-version');
    expect(plan.draft.title).toBe('release: 3.0.0');
    expect(plan.draft.body).toContain('\n## 3.0.0 (2026-11-14)\n');
    expect(plan.draft.body).toContain('<!-- stainlex:computed-version 1.3.0 -->');
    expect(laterVersion).toBe('3.0.0');
    expect(api.listPulls('o', 'r')[0]?.title).toBe('release: 3.0.0');
    expect(collector.list()).toEqual([]);
  });

  it('honours a pre-release version in the title', async () => {
    await runRelease(sourceAt('1.3.0'));
    await editTitle('release: 1.4.0-beta.1');

    expect(await runRelease(sourceAt('1.3.0'))).toBe('1.4.0-beta.1');
  });

  it.each([
    ['release: 1.0.0', 'below'],
    ['release: 1.3.0', 'equal to'],
    ['release: soon', 'not a version'],
    ['ship it', 'not the title pattern'],
  ])(
    'raises Release/TitleVersionInvalid for %s (%s) and keeps the computed version',
    async (title) => {
      await runRelease(sourceAt('1.3.0'));
      await editTitle(title);

      const version = await runRelease(sourceAt('1.3.0'));

      expect(version).toBe('1.4.0');
      expect(api.listPulls('o', 'r')[0]?.title).toBe('release: 1.4.0');
      expect(collector.list()).toEqual([
        expect.objectContaining({ code: 'Release/TitleVersionInvalid', severity: 'error' }),
      ]);
    },
  );

  it('reads a PR stainlex did not open by its changelog heading, so its own title is not an edit', async () => {
    await fake.send('POST', `${repoPath}/pulls`, {
      title: 'release: 1.2.4',
      head: defaultHead,
      base: 'main',
      body: 'Automated Release PR\n---\n\n## 1.2.4 (2026-11-10)\n',
    });

    expect(await runRelease(sourceAt('1.2.3'))).toBe('1.3.0');
    expect(collector.list()).toEqual([]);
  });

  it('starts a repository with no manifest at the first version and writes its manifest', async () => {
    const plan = await service.planPullRequest(sourceAt(null, { changelog: null }), collector);

    const files = new Map(plan?.files.map((file) => [file.path, file.content]));
    expect(plan?.version).toBe('0.1.0-alpha.1');
    expect(files.get('.release-please-manifest.json')).toBe('{\n  ".": "0.1.0-alpha.1"\n}');
    expect(files.get('CHANGELOG.md')).toMatch(
      /^# Changelog\n\n## 0\.1\.0-alpha\.1 \(2026-11-14\)\n/,
    );
  });

  it('plans nothing and calls no forge when no commit would reach the changelog', async () => {
    const source = sourceAt('1.2.3', { commits: [commit('test', 'e'), commit('ci', 'f')] });

    expect(await runRelease(source)).toBeNull();
    expect(api.listRecordedRequests()).toEqual([]);
  });
});
