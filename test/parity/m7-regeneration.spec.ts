import { join } from 'node:path';

import { releaseManagedPaths } from '@stainlex/repo';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { isScalar, isSeq, parseDocument } from 'yaml';

import type { IAdoptJsonReport } from '../../apps/cli/src/interfaces/i-adopt-json-report.js';
import type { IScriptedGithubApi } from '../support/interfaces/i-scripted-github-api.js';
import { startScriptedGithubApi } from '../support/scripted-github-api.mjs';
import { countLostLines, readCustomCode } from './adoption-custom-code.js';
import {
  adoptionRegenerationFixtures,
  unadoptedFixtures,
} from './adoption-regeneration-fixtures.js';
import {
  AdoptionRegenerationRepository,
  readPinnedInputs,
} from './adoption-regeneration-repository.js';
import { applySpecPatches, listSpecPatchFiles } from './adoption-spec-patches.js';
import { AdoptionBaseline } from './enums/adoption-baseline.enum.js';
import { fixtureMatrix } from './fixture-matrix.js';
import type { IAdoptionRegeneration } from './interfaces/i-adoption-regeneration.js';
import type { ICustomCodeDiff } from './interfaces/i-custom-code-diff.js';
import type { IExpectedRefusingCode } from './interfaces/i-expected-refusing-code.js';
import { repositoryRoot } from './parity-run-support.js';

/**
 * Task 641 (M7, F37/F46 success metric): on every adoption fixture whose target builds, the real
 * `stainlex adopt --push` against the scripted GitHub API (localhost only), then 10 regenerations
 * through `stainlex build --integrate --push`, each from the pinned inputs plus the first N committed
 * synthetic spec patches (`test/fixtures/adoption/spec-patches`). After each, `generated..next` must
 * still carry every custom line (0 lost, 0 added) and, outside release-managed paths and the files a
 * human resolved in a conflict review, equal C0 line for line (repo adoption §4). Every conflict
 * must be a pull request on the fake; every branch move on the mirror is a fast-forward, and the
 * mirror refuses anything else.
 *
 * The layout is constructed and labelled: G0 is stainlex's own build of the pinned inputs, because a
 * real adoption of the pinned tree refuses on public drift today (asserted below with its count).
 * Fixtures not adopted are listed with their reason in `adoption-regeneration-fixtures.ts`.
 */

/** One fixture's adoption, 10 regenerations and conflict reviews: several real TypeScript builds. */
const fixtureTimeoutMs = 3_600_000;

/** The code `build --integrate` raises when it opens a conflict review (F37). */
const conflictOpenedCode = 'Repo/ConflictPrOpened';

/** The code a broken invariant raises (F37). */
const customCodeChangedCode = 'Repo/CustomCodeChanged';

describe.each(adoptionRegenerationFixtures)('$fixtureId: adopt and 10 regenerations', (fixture) => {
  const scratchRoot = join(repositoryRoot, 'test/parity/.tmp/m7-regeneration', fixture.fixtureId);
  const pinned = readPinnedInputs(fixture);
  const regenerations: IAdoptionRegeneration[] = [];
  let api: IScriptedGithubApi;
  let repository: AdoptionRegenerationRepository;
  let c0: ICustomCodeDiff[] = [];
  let invariantExclusions: string[] = [];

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
    const [g0, n0] = repository.before;
    c0 = readCustomCode(repository.mirrorPath, g0, n0, releaseManagedPaths);
    invariantExclusions = [...releaseManagedPaths, ...readExtraFiles(repository, n0)];
  }, fixtureTimeoutMs);

  afterAll(async () => {
    vi.unstubAllEnvs();
    await api.stop();
  });

  it(
    'adopts the constructed layout: invariant held, one pull request, nothing forced',
    async () => {
      const [g0, n0] = repository.before;
      const run = await repository.adopt();

      const report = JSON.parse(run.stdout) as IAdoptJsonReport;
      expect(run.exitCode, run.stderr).toBe(0);
      expect(report.invariant?.isHeld).toBe(true);
      expect(report.findings.filter(({ code }) => code.startsWith('Adoption/'))).toEqual([]);
      const pulls = repository.listPulls();
      expect(pulls.map(({ state, head, base }) => [state, head.ref, base.ref])).toEqual([
        ['open', 'stainlex/adopt', 'next'],
      ]);
      const g1 = repository.readMirrorTip('generated') ?? '';
      expect(repository.gitMirror(['rev-parse', `${g1}^`])).toBe(g0);
      expect(repository.readMirrorTip('next')).toBe(n0);
      const c0Paths = c0.map(({ path }) => path);
      for (const path of [
        'README.md',
        'src/lib/cp.ts',
        'src/lib/push.ts',
        'src/lib/index.ts',
        'src/lib/adoption-greeting.ts',
      ]) {
        expect(c0Paths).toContain(path);
      }
      // The overlay's generated-line edit: one changed generated file under src/resources.
      expect(
        c0.filter(
          ({ path, removedLines }) =>
            path.startsWith('src/resources/') && removedLines.length === 1,
        ),
      ).toHaveLength(1);
      expect(
        countLostLines(
          c0,
          readCustomCode(repository.mirrorPath, g1, 'stainlex/adopt', releaseManagedPaths),
        ),
      ).toBe(0);
      repository.mergeAdoption(pulls[0]?.number ?? 0);
    },
    fixtureTimeoutMs,
  );

  it(
    'commits nothing on an unchanged rebuild after adoption',
    async () => {
      const tips = readTips(repository);

      const outcome = await repository.integrate(pinned);

      expect(outcome.error?.message ?? null).toBeNull();
      expect(readTips(repository)).toEqual(tips);
      expect(repository.listPulls()).toHaveLength(1);
    },
    fixtureTimeoutMs,
  );

  it(
    'loses 0 custom lines over 10 regenerations',
    async () => {
      expect(listSpecPatchFiles()).toHaveLength(10);
      const resolvedPaths = new Set<string>();
      for (let index = 1; index <= 10; index += 1) {
        const inputs = applySpecPatches(pinned, index);
        const regeneration = await regenerate(index, inputs);
        regenerations.push(regeneration);
        regeneration.resolvedPaths.forEach((path) => resolvedPaths.add(path));
        if (regeneration.isConflicted && index === 10) {
          // After the last patch, a rebuild of the same inputs lands the resolved review.
          const landed = await regenerate(index, inputs);
          expect(landed.isConflicted).toBe(false);
          Object.assign(regeneration, {
            lostLines: landed.lostLines,
            addedLines: landed.addedLines,
          });
        }
        if (index === 1) {
          expect(
            repository.gitMirror(['grep', '-l', 'adoptionPing', 'generated', '--', 'src']),
          ).not.toBe('');
        }
        if (!regeneration.isConflicted || index === 10) {
          expectInvariant(resolvedPaths, `regeneration ${String(index)}`);
        }
      }
      expect(regenerations.map(({ lostLines }) => lostLines)).toEqual(
        new Array<number>(10).fill(0),
      );
      expect(regenerations.map(({ addedLines }) => addedLines)).toEqual(
        new Array<number>(10).fill(0),
      );
    },
    fixtureTimeoutMs,
  );

  it('opens a PR for every conflict', () => {
    const conflicts = regenerations.filter(({ isConflicted }) => isConflicted);
    const reviews = repository
      .listPulls()
      .filter(({ head }) => head.ref === 'generated--merge-conflict');
    expect(conflicts.length).toBeGreaterThan(0);
    expect(
      conflicts.every(
        ({ isReviewOpened, hasForgePullRequest }) => isReviewOpened && hasForgePullRequest,
      ),
    ).toBe(true);
    expect(reviews).toHaveLength(conflicts.length);
    expect(
      reviews.every(
        ({ merged, base }) => merged === true && base.ref === 'integrated--merge-conflict',
      ),
    ).toBe(true);
    expect(conflicts.map(({ resolvedPaths }) => resolvedPaths.length > 0)).not.toContain(false);
    // Every review landed: the branch pair is gone once the resolution reached next.
    expect(repository.hasReviewBranches()).toBe(false);
    expect(regenerations.flatMap(({ codes }) => codes)).not.toContain(customCodeChangedCode);
  });

  it(
    `refuses adopting the pinned tree itself as G0 (${fixture.pinnedTreeRefusals.map(({ code, count }) => `${code} x${String(count)}`).join(', ')})`,
    async () => {
      const realApi = await startScriptedGithubApi();
      try {
        const real = await AdoptionRegenerationRepository.create(
          join(scratchRoot, 'pinned-tree'),
          fixture,
          realApi,
          AdoptionBaseline.pinnedTree,
        );
        const run = await real.adopt();

        const report = JSON.parse(run.stdout) as IAdoptJsonReport;
        expect(run.exitCode).toBe(1);
        expect(
          countCodes(
            report.findings.map(({ code }) => code).filter((code) => code.startsWith('Adoption/')),
          ),
        ).toEqual(fixture.pinnedTreeRefusals);
        expect(real.readMirrorTip('generated')).toBe(real.before[0]);
        expect(realApi.listPulls(...splitRepository(fixture.productionRepo))).toEqual([]);
      } finally {
        await realApi.stop();
      }
    },
    fixtureTimeoutMs,
  );

  /**
   * Runs one regeneration, checks every mirror move is a fast-forward, resolves a conflict review it
   * opened, and measures the custom code once it is integrated.
   *
   * @param index - its number.
   * @param inputs - the patched spec and config.
   * @returns its record.
   */
  async function regenerate(
    index: number,
    inputs: ReturnType<typeof applySpecPatches>,
  ): Promise<IAdoptionRegeneration> {
    const before = readTips(repository);
    const outcome = await repository.integrate(inputs);
    expect(outcome.error?.message ?? null, String(index)).toBeNull();
    const codes = outcome.diagnostics.map(({ code }) => code);
    expect(codes, String(index)).not.toContain(customCodeChangedCode);
    expectFastForwards(before, readTips(repository));
    const isConflicted = codes.includes(conflictOpenedCode);
    const isReviewOpened = repository.hasReviewBranches();
    const forgeReviews = repository
      .listPulls()
      .filter(({ state, head }) => state === 'open' && head.ref === 'generated--merge-conflict');
    expect(isReviewOpened, String(index)).toBe(isConflicted);
    const [generated = '', next = ''] = readTips(repository);
    if (index === regenerations.length + 1) {
      // A new patch always changes the generated tree, so it always commits on `generated`.
      expect(generated, String(index)).not.toBe(before[0]);
    }
    if (isConflicted) {
      expect(next, String(index)).toBe(before[1]);
    } else {
      expect(next, String(index)).not.toBe(before[1]);
      expect(
        repository.gitMirror([
          'log',
          '-1',
          '--format=%(trailers:key=Stainlex-Generated-Commit,valueonly)',
          next,
        ]),
        String(index),
      ).toBe(generated);
    }
    const after = readCustomCode(repository.mirrorPath, 'generated', 'next', releaseManagedPaths);
    return {
      index,
      codes,
      isConflicted,
      isReviewOpened,
      hasForgePullRequest: forgeReviews.length > 0,
      resolvedPaths: isConflicted ? repository.resolveReview(index) : [],
      lostLines: isConflicted ? 0 : countLostLines(c0, after),
      addedLines: isConflicted ? 0 : countLostLines(after, c0),
    };
  }

  /**
   * Asserts repo adoption §4's invariant on the integrated mirror: outside release-managed paths and
   * the files a human resolved in a review, `generated..next` equals C0 line for line; in the
   * resolved files, it adds exactly C0's lines.
   *
   * @param resolvedPaths - the files resolved in a review so far.
   * @param label - which regeneration, for failures.
   */
  function expectInvariant(resolvedPaths: ReadonlySet<string>, label: string): void {
    const now = readCustomCode(repository.mirrorPath, 'generated', 'next', invariantExclusions);
    const before = c0.filter(({ path }) => !invariantExclusions.includes(path));
    const unresolved = (diff: ICustomCodeDiff[]): ICustomCodeDiff[] =>
      diff.filter(({ path }) => !resolvedPaths.has(path));
    expect(unresolved(now), label).toEqual(unresolved(before));
    expect(
      now.map(({ path, addedLines }) => [path, addedLines]),
      label,
    ).toEqual(before.map(({ path, addedLines }) => [path, addedLines]));
  }

  /**
   * Asserts every branch a run moved on the mirror moved by a fast-forward.
   *
   * @param before - `generated` and `next` before.
   * @param after - and after.
   */
  function expectFastForwards(before: readonly string[], after: readonly string[]): void {
    before.forEach((tip, position) => {
      expect(repository.isAncestor(tip, after[position] ?? '')).toBe(true);
    });
  }
});

describe('the adoption fixtures', () => {
  it('lists every matrix row marked adopt, and lumaai, as regenerated or not, with a reason', () => {
    const listed = [
      ...adoptionRegenerationFixtures.map(({ fixtureId }) => fixtureId),
      ...unadoptedFixtures.map(({ fixtureId }) => fixtureId),
    ].sort();
    const expected = [
      ...fixtureMatrix.filter(({ adopt }) => adopt).map(({ id }) => id),
      'lumaai-python-6360134a',
    ].sort();
    expect(listed).toEqual(expected);
    expect(unadoptedFixtures.every(({ reason, owner }) => reason !== '' && owner !== '')).toBe(
      true,
    );
  });
});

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
 * Reads the `extra-files` of `release-please-config.json` at a commit: release-managed paths too.
 *
 * @param repository - the repository.
 * @param commit - the commit.
 * @returns the paths.
 */
function readExtraFiles(repository: AdoptionRegenerationRepository, commit: string): string[] {
  const extraFiles = parseDocument(
    repository.gitMirror(['show', `${commit}:release-please-config.json`]),
  ).get('extra-files');
  return isSeq(extraFiles)
    ? extraFiles.items.map((item) => String(isScalar(item) ? item.value : item))
    : [];
}

/**
 * Counts codes, sorted by code.
 *
 * @param codes - the codes.
 * @returns each with its count.
 */
function countCodes(codes: readonly string[]): IExpectedRefusingCode[] {
  return [...new Set(codes)]
    .sort()
    .map((code) => ({ code, count: codes.filter((each) => each === code).length }));
}

/**
 * Splits `owner/repo`.
 *
 * @param productionRepo - the slug.
 * @returns the owner and the repository.
 */
function splitRepository(productionRepo: string): [string, string] {
  const [owner = '', repo = ''] = productionRepo.split('/');
  return [owner, repo];
}
