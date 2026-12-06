import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseDocument } from 'yaml';

import { startScriptedGithubApi } from '../support/scripted-github-api.mjs';
import type { IScriptedGithubApi } from '../support/interfaces/i-scripted-github-api.js';
import { adoptionRegenerationFixtures } from './adoption-regeneration-fixtures.js';
import { AdoptionRegenerationRepository } from './adoption-regeneration-repository.js';
import { AdoptionBaseline } from './enums/adoption-baseline.enum.js';
import { repositoryRoot } from './parity-run-support.js';
import { ReleaseContinuationScenario, releaseBranch } from './release-continuation-scenario.js';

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

const adoptedTimeoutMs = 1_800_000;

/**
 * The adopted fixtures this script fits: the scenario walks a release from a 0.x manifest to 1.0.0.
 * lumaai-python (manifest 1.18.2, release-please `versioning: prerelease`) is not a 0.x release;
 * `m7-release-continuation-prerelease.spec.ts` covers it.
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
  let api: IScriptedGithubApi;
  let scenario: ReleaseContinuationScenario;
  let manifestAtAdoption = '';
  let tagsAfterFirstMerge: string[] = [];
  let releasesAfterFirstMerge: string[] = [];
  let tagsAfterGraduation: string[] = [];
  let adoptionExitCode = -1;

  beforeAll(async () => {
    api = await startScriptedGithubApi();
    vi.stubEnv('GITHUB_API_URL', api.origin);
    vi.stubEnv('GITHUB_TOKEN', 'token');
    const repository = await AdoptionRegenerationRepository.create(
      join(scratchRoot, 'constructed'),
      fixture,
      api,
      AdoptionBaseline.constructed,
    );
    adoptionExitCode = (await repository.adopt()).exitCode;
    repository.mergeAdoption(repository.listPulls()[0]?.number ?? 0);
    repository.createReleaseBranch(releaseBranch);
    scenario = new ReleaseContinuationScenario(fixture, scratchRoot, api, repository);
    manifestAtAdoption = scenario.readManifestVersion('next');

    await scenario.stage('adoption alone');
    await scenario.change('fix: a bug fix', 'a fix');
    await scenario.change('feat: a feature', 'a feat');
    await scenario.change('feat!: a breaking feature', 'a feat!');
    await scenario.merge('v0.3.0');
    tagsAfterFirstMerge = scenario.listTags();
    releasesAfterFirstMerge = scenario.listReleases().map(({ tag_name: tag }) => tag);
    await scenario.change('fix: a later bug fix', 'a fix after 0.3.0');
    await scenario.graduate('release: 1.0.0');
    await scenario.merge('v1.0.0');
    tagsAfterGraduation = scenario.listTags();
    await scenario.change('fix: a bug fix after 1.0.0', 'a fix after 1.0.0');
    await scenario.change('feat: a feature after 1.0.0', 'a feat after 1.0.0');
    await scenario.change('feat!: a breaking feature after 1.0.0', 'a feat! after 1.0.0');
  }, adoptedTimeoutMs);

  afterAll(async () => {
    vi.unstubAllEnvs();
    await api.stop();
  });

  it(`continues ${fixture.fixtureId} from its manifest version`, () => {
    expect(adoptionExitCode).toBe(0);
    expect(manifestAtAdoption).toBe('0.2.2');
    for (const [label, recorded] of scenario.stages) {
      expect(recorded.errorMessage, label).toBeNull();
      expect(recorded.openPullTitles, label).toHaveLength(1);
    }
    // F46 acceptance 4: a lone adoption commit and then a fix plan a patch from the manifest's 0.2.2,
    // never 0.1.0-alpha.1; the release branch's manifest stays at 0.2.2 until the PR merges.
    expect(scenario.read('adoption alone').version).toBe('0.2.3');
    expect(scenario.read('a fix').version).toBe('0.2.3');
    expect(scenario.read('a fix').releaseBranchManifestVersion).toBe('0.2.2');
  });

  it('bumps the manifest and the implicit version file with the release PR', () => {
    for (const label of [...scenario.stages.keys()]) {
      const recorded = scenario.read(label);
      expect(recorded.headManifestVersion, label).toBe(recorded.version);
      expect(recorded.headImplicitVersion, label).toBe(recorded.version);
    }
  });

  it('is a minor on a feat before 1.0.0, and a breaking commit never makes it a major', () => {
    expect(scenario.read('a feat').version).toBe('0.3.0');
    expect(scenario.read('a feat!').version).toBe('0.3.0');
    expect(Number(scenario.read('a feat!').version?.split('.')[0])).toBe(0);
  });

  it('continues from the merged release: the next fix is a patch from the new manifest', () => {
    expect(tagsAfterFirstMerge).toContain('v0.3.0');
    expect(releasesAfterFirstMerge).toEqual(['v0.3.0']);
    expect(scenario.read('a fix after 0.3.0').releaseBranchManifestVersion).toBe('0.3.0');
    expect(scenario.read('a fix after 0.3.0').version).toBe('0.3.1');
  });

  it('keeps a person graduating the release to 1.0.0, then bumps from 1.0.0 by the commit types', () => {
    expect(scenario.read('graduated').version).toBe('1.0.0');
    expect(tagsAfterGraduation).toContain('v1.0.0');
    expect(scenario.read('a fix after 1.0.0').releaseBranchManifestVersion).toBe('1.0.0');
    expect(scenario.read('a fix after 1.0.0').version).toBe('1.0.1');
    expect(scenario.read('a feat after 1.0.0').version).toBe('1.1.0');
    expect(scenario.read('a feat! after 1.0.0').version).toBe('2.0.0');
  });

  it('never plans a major without a ! commit', () => {
    // The person's graduation to 1.0.0 is the one major without a ! commit, and it is theirs.
    const majors = [...scenario.stages].filter(
      ([label, recorded]) =>
        label !== 'graduated' &&
        Number(recorded.version?.split('.')[0]) >
          Number(recorded.releaseBranchManifestVersion.split('.')[0]),
    );
    expect(majors.map(([label]) => label)).toEqual(['a feat! after 1.0.0']);
  });
});
