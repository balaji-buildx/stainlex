import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { startScriptedGithubApi } from '../support/scripted-github-api.mjs';
import type { IScriptedGithubApi } from '../support/interfaces/i-scripted-github-api.js';
import { stubCheckerVenv, stubSeededPyright } from './adoption-python-toolchain.js';
import { adoptionRegenerationFixtures } from './adoption-regeneration-fixtures.js';
import { AdoptionRegenerationRepository } from './adoption-regeneration-repository.js';
import { AdoptionBaseline } from './enums/adoption-baseline.enum.js';
import { repositoryRoot } from './parity-run-support.js';
import {
  ReleaseContinuationScenario,
  releaseBranch,
  releaseHead,
} from './release-continuation-scenario.js';

/**
 * Task 642's open item (M7 close): lumaai-python's release continuation from its manifest's `1.18.2`.
 * After `stainlex adopt --push` (the constructed layout of `m7-regeneration.spec.ts`) the action's
 * `release` mode runs on the scripted GitHub API.
 *
 * The pinned `release-please-config.json` sets `versioning: prerelease`, `prerelease: true` and no
 * `prerelease-type`, `bump-minor-pre-major: true`, and `extra-files: ["src/lumaai/_version.py"]`.
 * The expectations are release-please's own, read from the pinned source `ea20bc26` (F38's note of
 * 2026-11-13, "the version rules follow the pinned release-please source"), citing
 * `src/versioning-strategies/prerelease.ts`:
 *
 * - `1.18.2` is a stable version, so every bump is the plain numeric one with no pre-release part:
 *   `PrereleasePatchVersionUpdate`, `PrereleaseMinorVersionUpdate` and `PrereleaseMajorVersionUpdate`
 *   each end in `version.patch + 1`, `version.minor + 1` or `version.major + 1` with the
 *   (unset) `prereleaseType`; the pre-release counter only advances on a version that already
 *   has a pre-release part (lines 81-171 of the F38 note's citation).
 * - `fix` (and any other type) is a patch, `feat` a minor, a breaking commit a major;
 *   `bump-minor-pre-major` only clamps a major while `version.isPreMajor`, and 1.18.2 is not
 *   (`determineReleaseType`, lines 192-238).
 * - F38 acceptance 3: an adopted repo whose manifest says `3.2.1` continues at `3.2.2` or `3.3.0`,
 *   never at `0.1.0-alpha.1`; here `1.18.2` continues at `1.18.3`.
 * - The manifest, `pyproject.toml` (the implicit version file, 597-Q) and the `extra-files` entry
 *   `src/lumaai/_version.py` move with the PR; `main` is unchanged until the merge.
 * - The forge release's pre-release flag comes from `targets.*.publish.release.prerelease` (F38),
 *   not from release-please's `prerelease`; lumaai's `stainless.yml` sets none, so it is `false`.
 */

const adoptedTimeoutMs = 1_800_000;
const versionFile = 'src/lumaai/_version.py';
const fixture = adoptionRegenerationFixtures.find(
  ({ fixtureId }) => fixtureId === 'lumaai-python-6360134a',
);
if (fixture === undefined) {
  throw new Error('lumaai-python-6360134a is not an adoption fixture');
}
const versionLine = /^__version__ = "([^"]+)"/mu;

describe(`${fixture.fixtureId}: release continuation (versioning: prerelease)`, () => {
  const scratchRoot = join(repositoryRoot, 'test/parity/.tmp/m7-release', fixture.fixtureId);
  let api: IScriptedGithubApi;
  let scenario: ReleaseContinuationScenario;
  let adoptionExitCode = -1;
  let manifestAtAdoption = '';
  let tagsAfterMerge: string[] = [];
  let releasesAfterMerge: ReturnType<ReleaseContinuationScenario['listReleases']> = [];
  let versionFileAfterMerge = '';
  const headVersionFileVersions = new Map<string, string | undefined>();

  beforeAll(async () => {
    api = await startScriptedGithubApi();
    vi.stubEnv('GITHUB_API_URL', api.origin);
    vi.stubEnv('GITHUB_TOKEN', 'token');
    stubSeededPyright();
    await stubCheckerVenv(join(scratchRoot, 'checker'), fixture.checkerPythonMinor);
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
    recordHeadVersionFile('adoption alone');
    await change('fix: a bug fix', 'a fix');
    await change('feat: a feature', 'a feat');
    await change('feat!: a breaking feature', 'a feat!');
    await scenario.merge('v2.0.0');
    tagsAfterMerge = scenario.listTags();
    releasesAfterMerge = scenario.listReleases();
    versionFileAfterMerge = scenario.readFile(releaseBranch, versionFile);
    await change('fix: a bug fix after 2.0.0', 'a fix after 2.0.0');
    await change('feat: a feature after 2.0.0', 'a feat after 2.0.0');
  }, adoptedTimeoutMs);

  /**
   * Commits to `next`, runs the release, and records the `__version__` the PR's head branch carries.
   *
   * @param message - the commit message.
   * @param label - the stage's name.
   */
  async function change(message: string, label: string): Promise<void> {
    await scenario.change(message, label);
    recordHeadVersionFile(label);
  }

  /**
   * Records the `__version__` in `_version.py` on the release PR's head branch.
   *
   * @param label - the stage's name.
   */
  function recordHeadVersionFile(label: string): void {
    headVersionFileVersions.set(
      label,
      versionLine.exec(scenario.readFile(releaseHead, versionFile))?.[1],
    );
  }

  afterAll(async () => {
    vi.unstubAllEnvs();
    await api.stop();
  });

  it('adopts, then continues from the manifest version 1.18.2, never from 0.1.0-alpha.1', () => {
    expect(adoptionExitCode).toBe(0);
    expect(manifestAtAdoption).toBe('1.18.2');
    for (const [label, recorded] of scenario.stages) {
      expect(recorded.errorMessage, label).toBeNull();
      expect(recorded.openPullTitles, label).toHaveLength(1);
      expect(recorded.version, label).not.toContain('-');
    }
    // A lone adoption commit is a patch (repo adoption section 5), as is a fix.
    expect(scenario.read('adoption alone').version).toBe('1.18.3');
    expect(scenario.read('a fix').version).toBe('1.18.3');
    expect(scenario.read('a fix').releaseBranchManifestVersion).toBe('1.18.2');
  });

  it('plans a minor on a feat and a major on a feat! after 1.x (bump-minor-pre-major does not clamp it)', () => {
    expect(scenario.read('a feat').version).toBe('1.19.0');
    expect(scenario.read('a feat!').version).toBe('2.0.0');
  });

  it('bumps the manifest, pyproject.toml and the extra-files _version.py with the release PR', () => {
    for (const [label, recorded] of scenario.stages) {
      expect(recorded.headManifestVersion, label).toBe(recorded.version);
      expect(recorded.headImplicitVersion, label).toBe(recorded.version);
    }
    for (const [label, headVersion] of headVersionFileVersions) {
      expect(headVersion, label).toBe(scenario.read(label).version);
    }
  });

  it('tags the merge, creates one stable release, and moves the version file on the release branch', () => {
    expect(tagsAfterMerge).toContain('v2.0.0');
    expect(releasesAfterMerge.map(({ tag_name: tag, prerelease }) => [tag, prerelease])).toEqual([
      ['v2.0.0', false],
    ]);
    expect(versionLine.exec(versionFileAfterMerge)?.[1]).toBe('2.0.0');
    expect(versionFileAfterMerge).toContain('# x-release-please-version');
  });

  it('continues from the merged release: a fix is a patch, a feat a minor', () => {
    expect(scenario.read('a fix after 2.0.0').releaseBranchManifestVersion).toBe('2.0.0');
    expect(scenario.read('a fix after 2.0.0').version).toBe('2.0.1');
    expect(scenario.read('a feat after 2.0.0').version).toBe('2.1.0');
  });
});
