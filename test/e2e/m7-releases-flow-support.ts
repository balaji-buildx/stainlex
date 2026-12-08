import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { GithubGitHost } from '@stainlex/repo';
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
import { ChangelogWriterService } from '../../packages/release/src/services/changelog-writer.service.js';
import { applySpecPatches } from '../parity/adoption-spec-patches.js';
import { readPinnedInputs } from '../parity/adoption-regeneration-baseline.js';
import { AdoptionRegenerationRepository } from '../parity/adoption-regeneration-repository.js';
import { AdoptionBaseline } from '../parity/enums/adoption-baseline.enum.js';
import type { IAdoptionRegenerationFixture } from '../parity/interfaces/i-adoption-regeneration-fixture.js';
import type { IScriptedGithubApi } from '../support/interfaces/i-scripted-github-api.js';
import { repositoryRoot } from './e2e-support.js';
import type { IM7AdoptedRelease } from './interfaces/i-m7-releases-flow.js';
import { git } from './m6-f38-release-support.js';

/** The customer's release branch, where the release PR lands (constructed: pins carry no branches). */
const releaseBranch = 'main';

/** The release PR's head branch for base `main` (release workflow observed, §3). */
const releaseHead = 'release-please--branches--main--changes--next';

/** The changelog's date: fixed, so every run writes the same release PR (P3). */
const releaseDate = new Date('2026-12-06T00:00:00.000Z');

/** The first synthetic spec patch (task 641): one new endpoint, the spec change every leg ships. */
const specChangePatchCount = 1;

/** The new endpoint's path, which every file the spec change touched names. */
export const specChangePath = '/adoption/ping';

/**
 * Takes one adopted fixture from adoption to its release tag, through the action's own modes on the
 * scripted GitHub API: `stainlex adopt --push` (real, in process), the adoption PR's merge, the spec
 * change through the `build` mode (`generated`, then `next`), the `release` mode on the push to
 * `next` (the release PR), the release PR's merge, and the `release` mode on the merged PR (tag and
 * release). Records each hand-off; asserts nothing, so each `it` checks its own part.
 *
 * @param root - the fixture's scratch directory, recreated.
 * @param fixture - the adopted fixture (task 641's list).
 * @param api - the scripted GitHub API, the forge.
 * @returns what each stage did, and a clone at the release tag.
 * @remarks
 * The layout is task 641's constructed one (G0 is stainlex's own build of the pinned inputs at the
 * manifest's version), plus task 642's `main` release branch at N0. The spec change is synthetic
 * patch 01 (`test/fixtures/adoption/spec-patches`), the one patch every adopted fixture's writer takes.
 */
export async function releaseAdoptedFixture(
  root: string,
  fixture: IAdoptionRegenerationFixture,
  api: IScriptedGithubApi,
): Promise<IM7AdoptedRelease> {
  const repository = await AdoptionRegenerationRepository.create(
    join(root, 'constructed'),
    fixture,
    api,
    AdoptionBaseline.constructed,
  );
  const adoption = await repository.adopt();
  repository.mergeAdoption(repository.listPulls()[0]?.number ?? 0);
  repository.createReleaseBranch(releaseBranch);
  const adoptedVersion = readManifestVersion(repository, 'next');
  const tipsBefore = readTips(repository);
  const build = await repository.integrate(
    applySpecPatches(readPinnedInputs(fixture), specChangePatchCount),
  );
  const tipsAfter = readTips(repository);
  const runner = new ReleaseRunner(root, fixture, repository, api);
  const pushError = await runner.run({ ref: 'refs/heads/next' });
  const pull = repository
    .listPulls()
    .find(({ state, head }) => state === 'open' && head.ref === releaseHead);
  const version = pull?.title.replace('release: ', '') ?? '';
  const mergeCommit =
    pull === undefined ? '' : repository.mergeReleasePull(releaseHead, releaseBranch);
  const closedError = await runner.run(runner.closedEvent(pull?.title ?? '', mergeCommit));
  const releasedTree = join(root, 'released-tree');
  git(root, ['clone', '--quiet', '--branch', `v${version}`, repository.mirrorPath, releasedTree]);
  return {
    fixtureId: fixture.fixtureId,
    adoptionExitCode: adoption.exitCode,
    adoptedVersion,
    buildError: build.error?.message ?? null,
    tipsBefore,
    tipsAfter,
    nextGeneratedTrailer: readGeneratedCommitTrailer(repository),
    changedFiles: repository
      .gitMirror(['grep', '-l', specChangePath, 'generated', '--'])
      .split('\n')
      .filter((line) => line !== ''),
    releasePullTitle: pull?.title ?? null,
    version,
    releaseErrors: [pushError, closedError],
    mergeCommit,
    tagCommit: repository.gitMirror(['rev-parse', `v${version}^{commit}`]),
    releaseTags: api
      .listReleases(...splitRepository(fixture.productionRepo))
      .map(({ tag_name: tag }) => tag),
    releasedTree,
  };
}

/**
 * The action's `release` mode over the scripted forge, run in the repository's working clone with
 * the fixture's pinned config and a fixed changelog date, as task 642 runs it.
 */
class ReleaseRunner {
  private readonly service: ReleaseModeService;
  private eventCount = 0;

  /**
   * @param root - where the event files go.
   * @param fixture - the fixture, whose config and repository the release reads.
   * @param repository - the adopted repository.
   * @param api - the scripted forge.
   */
  constructor(
    private readonly root: string,
    private readonly fixture: IAdoptionRegenerationFixture,
    private readonly repository: AdoptionRegenerationRepository,
    private readonly api: IScriptedGithubApi,
  ) {
    const parts = createReleaseModeParts(new ActionInputService(), repository.workingPath);
    this.service = new ReleaseModeService({
      ...parts,
      releasePullRequestParts: {
        ...parts.releasePullRequestParts,
        changelog: new ChangelogWriterService({ now: (): Date => releaseDate }),
      },
      createHost: (settings): GithubGitHost =>
        new GithubGitHost({ ...settings, uploadBaseUrl: api.origin }),
    });
  }

  /**
   * Runs the release mode once for an event.
   *
   * @param event - the event that starts the run.
   * @returns the run's failure message, or `null`.
   */
  async run(event: IReleaseEvent): Promise<string | null> {
    this.eventCount += 1;
    const eventPath = join(this.root, `release-event-${String(this.eventCount)}.json`);
    writeFileSync(eventPath, JSON.stringify(event));
    const outcome = await this.service.run(
      inputsOf({
        config_path: join(repositoryRoot, this.fixture.configPath),
        github_token: 'token',
      }),
      {
        [repositoryVariable]: this.fixture.productionRepo,
        [apiUrlVariable]: this.api.origin,
        [eventPathVariable]: eventPath,
      },
    );
    return outcome.error?.message ?? null;
  }

  /**
   * Builds the `closed` event of the merged release PR.
   *
   * @param title - the release PR's title.
   * @param mergeCommit - its merge commit.
   * @returns the event.
   */
  closedEvent(title: string, mergeCommit: string): IReleaseEvent {
    const pull = this.repository.listPulls().find(({ head }) => head.ref === releaseHead);
    const repo = { full_name: this.fixture.productionRepo };
    return {
      action: 'closed',
      pull_request: {
        number: pull?.number ?? 0,
        title,
        body: pull?.body ?? '',
        merged: true,
        merge_commit_sha: mergeCommit,
        head: { ref: releaseHead, sha: 'a'.repeat(40), repo },
        base: { ref: releaseBranch, sha: mergeCommit, repo },
      },
    };
  }
}

/**
 * Splits `owner/name`.
 *
 * @param productionRepo - the repository.
 * @returns its owner and name.
 */
function splitRepository(productionRepo: string): [string, string] {
  const [owner = '', name = ''] = productionRepo.split('/');
  return [owner, name];
}

/**
 * Reads `generated` and `next` on the mirror.
 *
 * @param repository - the repository.
 * @returns the two tips, in that order.
 */
function readTips(repository: AdoptionRegenerationRepository): string[] {
  return ['generated', 'next'].map((branch) => repository.readMirrorTip(branch) ?? '');
}

/**
 * Reads the manifest's root version at a branch on the mirror.
 *
 * @param repository - the repository.
 * @param branch - the branch.
 * @returns the version, or empty when the manifest holds none.
 */
function readManifestVersion(repository: AdoptionRegenerationRepository, branch: string): string {
  const version: unknown = parseDocument(
    repository.gitMirror(['show', `${branch}:.release-please-manifest.json`]),
  ).get('.');
  return typeof version === 'string' ? version : '';
}

/**
 * Reads the newest `Stainlex-Generated-Commit` trailer on `next`'s first-parent history, as task
 * 641 reads it.
 *
 * @param repository - the repository.
 * @returns the trailer's value, or empty when none carries one.
 */
function readGeneratedCommitTrailer(repository: AdoptionRegenerationRepository): string {
  return (
    repository
      .gitMirror([
        'log',
        '--first-parent',
        '--format=%(trailers:key=Stainlex-Generated-Commit,valueonly)',
        'next',
      ])
      .split('\n')
      .find((line) => line.trim() !== '')
      ?.trim() ?? ''
  );
}
