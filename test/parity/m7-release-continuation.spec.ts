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
 * `feat` a minor and only a `!` commit a major. The manifest and every path G0 carries the version
 * in (the implicit version file, task 597-Q, and the marked `extra-files`, read from the pinned
 * release config) move with the PR. The releases run through the action's `release` mode. hypeman-go
 * (manifest 0.21.0) joins hypeman-ts (0.2.2) here since task go-regens (2026-12-06).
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
  readPinnedManifestVersion(pinnedTree).startsWith('0.'),
);

describe.each(preOneFixtures)('$fixtureId: release continuation', (fixture) => {
  const scratchRoot = join(repositoryRoot, 'test/parity/.tmp/m7-release', fixture.fixtureId);
  // The versions follow from the manifest's by the release-please rules above: a patch adds 1 to
  // the patch number; a feat before 1.0.0 (bump-minor-pre-major) adds 1 to the minor.
  const manifestVersion = readPinnedManifestVersion(fixture.pinnedTree);
  const [major = 0, minor = 0, patch = 0] = manifestVersion.split('.').map(Number);
  const patchRelease = `${String(major)}.${String(minor)}.${String(patch + 1)}`;
  const minorRelease = `${String(major)}.${String(minor + 1)}.0`;
  const patchAfterMinor = `${String(major)}.${String(minor + 1)}.1`;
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
    await scenario.merge(`v${minorRelease}`);
    tagsAfterFirstMerge = scenario.listTags();
    releasesAfterFirstMerge = scenario.listReleases().map(({ tag_name: tag }) => tag);
    await scenario.change('fix: a later bug fix', `a fix after ${minorRelease}`);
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
    expect(manifestAtAdoption).toBe(manifestVersion);
    for (const [label, recorded] of scenario.stages) {
      expect(recorded.errorMessage, label).toBeNull();
      expect(recorded.openPullTitles, label).toHaveLength(1);
    }
    // F46 acceptance 4: a lone adoption commit and then a fix plan a patch from the manifest's
    // version, never 0.1.0-alpha.1; the release branch's manifest stays there until the PR merges.
    expect(scenario.read('adoption alone').version).toBe(patchRelease);
    expect(scenario.read('a fix').version).toBe(patchRelease);
    expect(scenario.read('a fix').releaseBranchManifestVersion).toBe(manifestVersion);
  });

  it('bumps the manifest and the version files with the release PR', () => {
    for (const label of [...scenario.stages.keys()]) {
      const recorded = scenario.read(label);
      expect(recorded.headManifestVersion, label).toBe(recorded.version);
      expect(recorded.headStaleVersionPaths, label).toEqual([]);
    }
  });

  it('is a minor on a feat before 1.0.0, and a breaking commit never makes it a major', () => {
    expect(scenario.read('a feat').version).toBe(minorRelease);
    expect(scenario.read('a feat!').version).toBe(minorRelease);
    expect(Number(scenario.read('a feat!').version?.split('.')[0])).toBe(0);
  });

  it('continues from the merged release: the next fix is a patch from the new manifest', () => {
    const fixAfterMinor = scenario.read(`a fix after ${minorRelease}`);
    expect(tagsAfterFirstMerge).toContain(`v${minorRelease}`);
    expect(releasesAfterFirstMerge).toEqual([`v${minorRelease}`]);
    expect(fixAfterMinor.releaseBranchManifestVersion).toBe(minorRelease);
    expect(fixAfterMinor.version).toBe(patchAfterMinor);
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

/**
 * Reads the root version of a pinned tree's `.release-please-manifest.json`.
 *
 * @param pinnedTree - the pinned tree, relative to the repository's root.
 * @returns the version.
 */
function readPinnedManifestVersion(pinnedTree: string): string {
  return String(
    parseDocument(
      readFileSync(join(repositoryRoot, pinnedTree, '.release-please-manifest.json'), 'utf8'),
    ).get('.'),
  );
}
