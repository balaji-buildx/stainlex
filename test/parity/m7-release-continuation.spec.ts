import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ChangelogWriterService } from '../../packages/release/src/services/changelog-writer.service.js';
import { GithubGitHost } from '@stainlex/repo';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseDocument } from 'yaml';

import { createReleaseModeParts } from '../../apps/action/src/action.module.js';
import { eventPathVariable } from '../../apps/action/src/constants/build-mode.constant.js';
import {
  apiUrlVariable,
  repositoryVariable,
} from '../../apps/action/src/constants/sync-mode.constant.js';
import type { IReleaseEvent } from '../../apps/action/src/interfaces/i-release-event.js';
import { ActionInputService } from '../../apps/action/src/services/action-input.service.js';
import { ReleaseModeService } from '../../apps/action/src/services/release-mode.service.js';
import { inputsOf } from '../../apps/action/src/services/sync-mode.spec-support.js';
import type { IScriptedGithubApi } from '../support/interfaces/i-scripted-github-api.js';
import { startScriptedGithubApi } from '../support/scripted-github-api.mjs';
import { adoptionRegenerationFixtures } from './adoption-regeneration-fixtures.js';
import { AdoptionRegenerationRepository } from './adoption-regeneration-repository.js';
import { AdoptionBaseline } from './enums/adoption-baseline.enum.js';
import type { IReleaseContinuationStage } from './interfaces/i-release-continuation-stage.js';
import { repositoryRoot } from './parity-run-support.js';

/**
 * Task 642 (M7, F46 acceptance 4, F38 acceptance 3): on every adopted fixture, after `stainlex adopt
 * --push` (the real command, scripted GitHub API on localhost) the release PR continues from the
 * manifest's version: a lone adoption commit is a patch (repo adoption section 5, note of
 * 2026-12-04), a `fix` stays a patch, a `feat` is a minor before 1.0.0, a `!` commit never leaves
 * the minor before 1.0.0, and after a person graduates the release to 1.0.0 a `fix` is a patch, a
 * `feat` a minor and only a `!` commit a major. The manifest and the implicit version file move
 * with the PR (task 597-Q). The releases run through the action's `release` mode.
 *
 * The layout is the constructed one of task 641 (the pinned trees carry no branches), plus a
 * `main` release branch at the release commit N0, the manifest's version tagged.
 */

const releaseBranch = 'main';
const releaseHead = 'release-please--branches--main--changes--next';
const adoptedTimeoutMs = 1_800_000;
const releaseDate = new Date('2026-12-05T00:00:00.000Z');
const pushToNext: IReleaseEvent = { ref: 'refs/heads/next' };

/**
 * The adopted fixtures this script fits: the scenario walks a release from a 0.x manifest to 1.0.0.
 * lumaai-python (adopted by task py-adopt, manifest 1.18.2 with release-please `versioning:
 * prerelease`) is not a 0.x release, so its continuation is not covered here (an open item for the
 * M7 close, reported with task py-adopt's fix round 1).
 */
const preOneFixtures = adoptionRegenerationFixtures.filter(({ pinnedTree }) =>
  String(
    parseDocument(
      readFileSync(join(repositoryRoot, pinnedTree, '.release-please-manifest.json'), 'utf8'),
    ).get('.'),
  ).startsWith('0.'),
);

describe.each(preOneFixtures)('$fixtureId: release continuation', (fixture) => {
  const scratchRoot = join(repositoryRoot, 'test/parity/.tmp/m7-release', fixture.fixtureId);
  const stages = new Map<string, IReleaseContinuationStage>();
  let api: IScriptedGithubApi;
  let repository: AdoptionRegenerationRepository;
  let service: ReleaseModeService;
  let eventCount = 0;
  let manifestAtAdoption = '';
  let tagsAfterFirstMerge: string[] = [];
  let releasesAfterFirstMerge: string[] = [];
  let tagsAfterGraduation: string[] = [];
  let adoptionExitCode = -1;

  beforeAll(async () => {
    api = await startScriptedGithubApi();
    vi.stubEnv('GITHUB_API_URL', api.origin);
    vi.stubEnv('GITHUB_TOKEN', 'token');
    repository = await AdoptionRegenerationRepository.create(
      join(scratchRoot, 'constructed'),
      fixture,
      api,
      AdoptionBaseline.constructed,
    );
    adoptionExitCode = (await repository.adopt()).exitCode;
    repository.mergeAdoption(repository.listPulls()[0]?.number ?? 0);
    repository.createReleaseBranch(releaseBranch);
    manifestAtAdoption = readManifestVersion('next');
    service = createService();

    await stage('adoption alone');
    await change('fix: a bug fix', 'a fix');
    await change('feat: a feature', 'a feat');
    await change('feat!: a breaking feature', 'a feat!');
    await merge('v0.3.0');
    tagsAfterFirstMerge = repository.gitMirror(['tag', '--list']).split('\n');
    releasesAfterFirstMerge = api.listReleases(owner(), name()).map(({ tag_name: tag }) => tag);
    await change('fix: a later bug fix', 'a fix after 0.3.0');
    await graduate('release: 1.0.0');
    await merge('v1.0.0');
    tagsAfterGraduation = repository.gitMirror(['tag', '--list']).split('\n');
    await change('fix: a bug fix after 1.0.0', 'a fix after 1.0.0');
    await change('feat: a feature after 1.0.0', 'a feat after 1.0.0');
    await change('feat!: a breaking feature after 1.0.0', 'a feat! after 1.0.0');
  }, adoptedTimeoutMs);

  afterAll(async () => {
    vi.unstubAllEnvs();
    await api.stop();
  });

  it(`continues ${fixture.fixtureId} from its manifest version`, () => {
    expect(adoptionExitCode).toBe(0);
    expect(manifestAtAdoption).toBe('0.2.2');
    for (const [label, recorded] of stages) {
      expect(recorded.errorMessage, label).toBeNull();
      expect(recorded.openPullTitles, label).toHaveLength(1);
    }
    // F46 acceptance 4: a lone adoption commit and then a fix plan a patch from the manifest's 0.2.2,
    // never 0.1.0-alpha.1; the release branch's manifest stays at 0.2.2 until the PR merges.
    expect(read('adoption alone').version).toBe('0.2.3');
    expect(read('a fix').version).toBe('0.2.3');
    expect(read('a fix').releaseBranchManifestVersion).toBe('0.2.2');
  });

  it('bumps the manifest and the implicit version file with the release PR', () => {
    for (const label of [...stages.keys()]) {
      const recorded = read(label);
      expect(recorded.headManifestVersion, label).toBe(recorded.version);
      expect(recorded.headImplicitVersion, label).toBe(recorded.version);
    }
  });

  it('is a minor on a feat before 1.0.0, and a breaking commit never makes it a major', () => {
    expect(read('a feat').version).toBe('0.3.0');
    expect(read('a feat!').version).toBe('0.3.0');
    expect(Number(read('a feat!').version?.split('.')[0])).toBe(0);
  });

  it('continues from the merged release: the next fix is a patch from the new manifest', () => {
    expect(tagsAfterFirstMerge).toContain('v0.3.0');
    expect(releasesAfterFirstMerge).toEqual(['v0.3.0']);
    expect(read('a fix after 0.3.0').releaseBranchManifestVersion).toBe('0.3.0');
    expect(read('a fix after 0.3.0').version).toBe('0.3.1');
  });

  it('keeps a person graduating the release to 1.0.0, then bumps from 1.0.0 by the commit types', () => {
    expect(read('graduated').version).toBe('1.0.0');
    expect(tagsAfterGraduation).toContain('v1.0.0');
    expect(read('a fix after 1.0.0').releaseBranchManifestVersion).toBe('1.0.0');
    expect(read('a fix after 1.0.0').version).toBe('1.0.1');
    expect(read('a feat after 1.0.0').version).toBe('1.1.0');
    expect(read('a feat! after 1.0.0').version).toBe('2.0.0');
  });

  it('never plans a major without a ! commit', () => {
    // The person's graduation to 1.0.0 is the one major without a ! commit, and it is theirs.
    const majors = [...stages].filter(
      ([label, recorded]) =>
        label !== 'graduated' &&
        Number(recorded.version?.split('.')[0]) >
          Number(recorded.releaseBranchManifestVersion.split('.')[0]),
    );
    expect(majors.map(([label]) => label)).toEqual(['a feat! after 1.0.0']);
  });

  /**
   * Reads a recorded stage.
   *
   * @param label - the stage.
   * @returns it.
   * @throws Error when no such stage ran.
   */
  function read(label: string): IReleaseContinuationStage {
    const recorded = stages.get(label);
    if (recorded === undefined) {
      throw new Error(`no stage ${label}`);
    }
    return recorded;
  }

  function owner(): string {
    return fixture.productionRepo.split('/')[0] ?? '';
  }

  function name(): string {
    return fixture.productionRepo.split('/')[1] ?? '';
  }

  /**
   * Builds the release mode over the scripted forge, with a fixed changelog date (P3).
   *
   * @returns the service.
   */
  function createService(): ReleaseModeService {
    const parts = createReleaseModeParts(new ActionInputService(), repository.workingPath);
    return new ReleaseModeService({
      ...parts,
      releasePullRequestParts: {
        ...parts.releasePullRequestParts,
        changelog: new ChangelogWriterService({ now: () => releaseDate }),
      },
      createHost: (settings): GithubGitHost =>
        new GithubGitHost({ ...settings, uploadBaseUrl: api.origin }),
    });
  }

  /**
   * Runs the release mode once for an event.
   *
   * @param event - the event that starts the run.
   * @returns the findings' codes and the failure's message.
   */
  async function run(
    event: IReleaseEvent,
  ): Promise<Pick<IReleaseContinuationStage, 'codes' | 'errorMessage'>> {
    eventCount += 1;
    const eventPath = join(scratchRoot, `event-${String(eventCount)}.json`);
    writeFileSync(eventPath, JSON.stringify(event));
    const outcome = await service.run(
      inputsOf({
        config_path: join(repositoryRoot, fixture.configPath),
        github_token: 'token',
      }),
      {
        [repositoryVariable]: fixture.productionRepo,
        [apiUrlVariable]: api.origin,
        [eventPathVariable]: eventPath,
      },
    );
    return {
      codes: outcome.diagnostics.map(({ code }) => code),
      errorMessage: outcome.error?.message ?? null,
    };
  }

  /**
   * Runs a push to `next` and records the release PR.
   *
   * @param label - the stage's name.
   */
  async function stage(label: string): Promise<void> {
    stages.set(label, { ...(await run(pushToNext)), ...readPullRequest(label) });
  }

  /**
   * Commits a change to `next` as the customer, then runs the release.
   *
   * @param message - the commit message.
   * @param label - the stage's name.
   */
  async function change(message: string, label: string): Promise<void> {
    repository.commitToNext(message);
    await stage(label);
  }

  /**
   * Edits the open release PR's title as a person does, and runs the `edited` event.
   *
   * @param title - the new title.
   */
  async function graduate(title: string): Promise<void> {
    const pull = openReleasePull();
    const before = pull.title;
    await fetch(`${api.origin}/repos/${fixture.productionRepo}/pulls/${String(pull.number)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title }),
    });
    const outcome = await run(releaseEvent('edited', title, null, before));
    stages.set('graduated', { ...outcome, ...readPullRequest('graduated') });
  }

  /**
   * Merges the open release PR with a merge commit and runs the `closed` event, which tags it.
   *
   * @param tag - the tag the merge must carry, for a failure message.
   */
  async function merge(tag: string): Promise<void> {
    const pull = openReleasePull();
    const mergeCommit = repository.mergeReleasePull(releaseHead, releaseBranch);
    const outcome = await run(releaseEvent('closed', pull.title, mergeCommit));
    expect(outcome.errorMessage, tag).toBeNull();
  }

  /**
   * Finds the open release pull request.
   *
   * @returns it.
   * @throws Error when none is open.
   */
  function openReleasePull(): ReturnType<AdoptionRegenerationRepository['listPulls']>[number] {
    const pull = repository
      .listPulls()
      .find(({ state, head }) => state === 'open' && head.ref === releaseHead);
    if (pull === undefined) {
      throw new Error('no open release pull request');
    }
    return pull;
  }

  /**
   * Builds the `pull_request` event of the release PR.
   *
   * @param action - the action.
   * @param title - the title now.
   * @param mergeCommit - the merge commit, or `null`.
   * @param previousTitle - the title before an edit.
   * @returns the event.
   */
  function releaseEvent(
    action: string,
    title: string,
    mergeCommit: string | null,
    previousTitle?: string,
  ): IReleaseEvent {
    const pull = repository.listPulls().find(({ head }) => head.ref === releaseHead);
    return {
      action,
      ...(previousTitle === undefined ? {} : { changes: { title: { from: previousTitle } } }),
      pull_request: {
        number: pull?.number ?? 0,
        title,
        body: pull?.body ?? '',
        merged: mergeCommit !== null,
        merge_commit_sha: mergeCommit,
        head: {
          ref: releaseHead,
          sha: 'a'.repeat(40),
          repo: { full_name: fixture.productionRepo },
        },
        base: {
          ref: releaseBranch,
          sha: 'b'.repeat(40),
          repo: { full_name: fixture.productionRepo },
        },
      },
    };
  }

  /**
   * Reads the open release PR and its head branch's files from the mirror.
   *
   * @param label - the stage's name.
   * @returns what the stage records of the PR.
   */
  function readPullRequest(
    label: string,
  ): Omit<IReleaseContinuationStage, 'codes' | 'errorMessage'> {
    const open = repository
      .listPulls()
      .filter(({ state, head }) => state === 'open' && head.ref.startsWith('release-please--'));
    const hasHead = repository.readMirrorTip(releaseHead) !== null;
    return {
      label,
      openPullTitles: open.map(({ title }) => title),
      version: open[0]?.title.replace('release: ', '') ?? null,
      headManifestVersion: hasHead ? readManifestVersion(releaseHead) : null,
      headImplicitVersion: hasHead ? readImplicitVersion(releaseHead) : null,
      releaseBranchManifestVersion: readManifestVersion(releaseBranch),
    };
  }

  /**
   * Reads the manifest's root version at a branch on the mirror.
   *
   * @param branch - the branch.
   * @returns the version.
   */
  function readManifestVersion(branch: string): string {
    const version: unknown = parseDocument(
      repository.gitMirror(['show', `${branch}:.release-please-manifest.json`]),
    ).get('.');
    return typeof version === 'string' ? version : '';
  }

  /**
   * Reads the implicit version file's first `version` at a branch on the mirror.
   *
   * @param branch - the branch.
   * @returns the version, or `null` when the file carries none.
   */
  function readImplicitVersion(branch: string): string | null {
    const text = repository.gitMirror(['show', `${branch}:${fixture.implicitVersionFile}`]);
    return /"?version"?\s*[=:]\s*"([^"]+)"/u.exec(text)?.[1] ?? null;
  }
});
