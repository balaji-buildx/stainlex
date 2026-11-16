import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { resolveSuiteScratchRoot, testTimeoutMs } from './e2e-support.js';
import type { IF37Build } from './interfaces/i-f37-build.js';
import { createdRemotes, F37SdkRepository, remoteTipMoves } from './m6-f37-sdk-repository.js';
import {
  buildSpecVariant,
  listForceLiterals,
  recordedGit,
  runGit,
} from './m6-f37-suite-support.js';

/**
 * F37 acceptance 1 to 5 on the TypeScript target, end to end (M6b task 570). The built CLI generates
 * the acme SDK from the acme spec (`00`), from each of the ten spec variants in
 * `test/fixtures/repo/spec-variants` (`01` to `10`, each adding one field to `Account`; `05` also
 * rewords the `nickname` doc line) and from the acme spec with `stainless-health.yml` (`health`).
 * Each scenario then commits those builds onto `generated` of a clone of a local bare repository
 * and runs the merge chain `build --integrate --push` runs, with the conflict review opened on the
 * scripted GitHub API. Every git command those services run is recorded for acceptance 5.
 */

const scratchRoot = resolveSuiteScratchRoot('m6-f37-custom-code');

/** The variants, in the order the scenarios regenerate them. */
const variants: readonly string[] = [
  '00',
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
];

/** The custom method acceptance 1 adds in `src/lib/`. */
const customMethodPath = 'src/lib/greeting.ts';
const customMethod = [
  "import type { Account } from '../resources/accounts';",
  '',
  '/** Greets an account by name: custom code that no regeneration may touch. */',
  'export function greetAccount(account: Account): string {',
  "  return 'Hello, '.concat(account.name);",
  '}',
  '',
].join('\n');

/** The generated file acceptance 2 edits on `next`, and the doc line it edits. */
const accountsPath = 'src/resources/accounts.ts';
const customNicknameLine = '   * The nickname, as the dashboard shows it.';

/** The paths stainlex's own production code names with `--force` or `+refs/`, and why each is safe. */
const allowedForceLiterals: readonly string[] = [
  // The leased delete of a conflict review branch: `push --force-with-lease=<ref>:<tip> --delete`.
  `packages/repo/src/services/git-branch.service.ts: \`--force-with-lease=${'$'}{ref}:${'$'}{tip}\``,
  // A fetch into a fresh mirror clone (`GitCloneService`), never a push.
  "packages/repo/src/services/git-clone.service.ts: '+refs/*:refs/*'",
  // `git worktree remove --force` of a scratch worktree stainlex made.
  "packages/repo/src/services/scratch-worktree.service.ts: '--force'",
];

describe('F37 acceptance on TypeScript (custom-code preservation)', () => {
  const builds = new Map<string, IF37Build>();
  let sdk: F37SdkRepository | undefined;
  let scenario = 0;

  /**
   * Returns a build made in `beforeAll`.
   *
   * @param variant - its name.
   * @returns the build.
   */
  function build(variant: string): IF37Build {
    const found = builds.get(variant);
    if (found === undefined) {
      throw new Error(`no ${variant} build`);
    }
    return found;
  }

  /**
   * Creates a fresh SDK repository for one scenario.
   *
   * @returns the repository.
   */
  async function createSdk(): Promise<F37SdkRepository> {
    scenario += 1;
    sdk = await F37SdkRepository.create(join(scratchRoot, 'scenarios', String(scenario)));
    return sdk;
  }

  beforeAll(async () => {
    rmSync(scratchRoot, { recursive: true, force: true });
    for (const variant of [...variants, 'health']) {
      builds.set(variant, await buildSpecVariant(scratchRoot, variant));
    }
  }, 20 * testTimeoutMs);

  afterEach(async () => {
    await sdk?.stop();
    sdk = undefined;
  });

  it(
    'f37-acceptance-1: a src/lib method survives ten regenerations, and the invariant after each shows only it',
    async () => {
      const repository = await createSdk();
      expect((await repository.regenerate(build('00'))).isIntegrated).toBe(true);
      repository.commitByHand(
        'next',
        (worktree) => F37SdkRepository.writeFile(worktree, customMethodPath, customMethod),
        'add a custom method',
      );

      for (const variant of variants.slice(1)) {
        const regeneration = await repository.regenerate(build(variant));

        expect(regeneration.committedGenerated, variant).not.toBeNull();
        expect(regeneration.isIntegrated, variant).toBe(true);
        expect(regeneration.codes, variant).not.toContain('Repo/CustomCodeChanged');
        expect(repository.git(['diff', '--name-only', 'generated', 'next']), variant).toBe(
          customMethodPath,
        );
        expect(repository.git(['show', `next:${customMethodPath}`])).toBe(customMethod.trimEnd());
        expect(
          repository.git([
            'log',
            '-1',
            '--format=%(trailers:key=Stainlex-Generated-Commit,valueonly)',
            'next',
          ]),
        ).toBe(regeneration.committedGenerated);
      }
      expect(repository.git(['rev-parse', 'next'])).toBe(
        runGit(repository.remote, ['rev-parse', 'next']),
      );
    },
    testTimeoutMs,
  );

  it(
    'f37-acceptance-2: a conflict PR opens on the scripted API, two later builds queue, and after its merge both reach next in order',
    async () => {
      const repository = await createSdk();
      await repository.regenerate(build('04'));
      repository.commitByHand(
        'next',
        (worktree) => {
          const text = F37SdkRepository.readFile(worktree, accountsPath);
          const edited = text.replace('   * The nickname.', customNicknameLine);
          expect(edited).not.toBe(text);
          F37SdkRepository.writeFile(worktree, accountsPath, edited);
        },
        'reword the nickname doc line',
      );
      const nextBeforeConflict = repository.git(['rev-parse', 'next']);

      const conflicting = await repository.regenerate(build('05'));

      expect(conflicting.codes).toContain('Repo/ConflictPrOpened');
      const [pull] = repository.api.listPulls('acme', 'acme-sdk');
      expect(pull).toMatchObject({ state: 'open' });
      expect([pull?.head.ref, pull?.base.ref]).toEqual([
        'generated--merge-conflict',
        'integrated--merge-conflict',
      ]);

      const queued: string[] = [];
      for (const variant of ['06', '07']) {
        const paused = await repository.regenerate(build(variant));
        expect(paused.codes, variant).toContain('Repo/IntegrationPaused');
        queued.push(paused.committedGenerated ?? '');
      }
      expect(repository.git(['rev-parse', 'next'])).toBe(nextBeforeConflict);
      expect(runGit(repository.remote, ['rev-parse', 'generated'])).toBe(queued[1]);

      await resolveReview(repository);
      const resumed = await repository.regenerate(null);

      expect(resumed.isIntegrated).toBe(true);
      expect(resumed.codes).not.toContain('Repo/CustomCodeChanged');
      const carried = repository
        .git([
          'log',
          '--first-parent',
          '--format=%(trailers:key=Stainlex-Generated-Commit,valueonly)',
          'next',
        ])
        .split('\n')
        .filter((line) => line !== '');
      expect(carried.slice(0, 2)).toEqual([queued[1], queued[0]]);
      const accounts = repository.git(['show', `next:${accountsPath}`]);
      expect(accounts).toContain(customNicknameLine);
      expect(accounts).toContain('field_07?: string;');
      expect(runGit(repository.remote, ['branch', '--list', '*merge-conflict'])).toBe('');
      expect(repository.git(['diff', '--name-only', 'generated', 'next'])).toBe(accountsPath);
    },
    testTimeoutMs,
  );

  it(
    'f37-acceptance-3: a keep_files path the generator deletes is untouched, with Repo/KeepFileKept',
    async () => {
      const repository = await createSdk();
      const keepFiles = ['src/resources/health.ts'];
      await repository.regenerate(build('health'), keepFiles);
      const keptBlob = repository.git(['rev-parse', 'generated:src/resources/health.ts']);
      expect(existsSync(join(build('00').tree, 'src/resources/health.ts'))).toBe(false);

      const regeneration = await repository.regenerate(build('00'), keepFiles);

      expect(regeneration.codes).toContain('Repo/KeepFileKept');
      expect(regeneration.isIntegrated).toBe(true);
      for (const branch of ['generated', 'next']) {
        expect(repository.git(['rev-parse', `${branch}:src/resources/health.ts`]), branch).toBe(
          keptBlob,
        );
      }
      expect(repository.git(['diff', '--name-only', 'generated', 'next'])).toBe('');
    },
    testTimeoutMs,
  );

  // Phase 3 (F37 acceptance 4, ON-59): phase 2 replays no recorded resolution, and a config branch
  // conflict opens no review (ON-61), so the same conflict is resolved again on `next`.
  it.todo('f37-acceptance-4 (phase 3, ON-59): a resolution on feature-x is not reopened on next');

  it(
    'f37-acceptance-5: never force-push: push arguments, receive.denyNonFastForwards, fast-forward tips, and no force literal',
    async () => {
      const repository = await createSdk();
      await repository.regenerate(build('00'));
      await repository.regenerate(build('01'));

      const pushes = recordedGit.listPushArguments();
      expect(pushes.length).toBeGreaterThan(0);
      for (const args of pushes) {
        const leases = args.filter((arg) => arg.startsWith('--force-with-lease='));
        expect(
          args.filter((arg) => /^(?:--force|-f|--force-if-includes|\+.*)$/u.test(arg)),
        ).toEqual([]);
        expect(leases.every((lease) => /=refs\/heads\/[^:]+:[0-9a-f]{40}$/u.test(lease))).toBe(
          true,
        );
        expect(leases.length === 0 || args.includes('--delete')).toBe(true);
      }
      for (const remote of createdRemotes) {
        expect(runGit(remote, ['config', '--get', 'receive.denyNonFastForwards'])).toBe('true');
      }
      expect(remoteTipMoves.length).toBeGreaterThan(0);
      for (const { remote, before, after } of remoteTipMoves) {
        runGit(remote, ['merge-base', '--is-ancestor', before, after]);
      }
      expect(listForceLiterals()).toEqual([...allowedForceLiterals].sort());
    },
    testTimeoutMs,
  );
});

/**
 * Resolves the conflict review the way a human does locally: merges `generated--merge-conflict`
 * into `integrated--merge-conflict` with a merge commit, keeps the generator's file with the custom
 * doc line, pushes the review's base branch, then closes the pull request on the scripted API (it
 * has no merge route; stainlex reads the merge from git alone).
 *
 * @param repository - the SDK repository with an open review.
 */
async function resolveReview(repository: F37SdkRepository): Promise<void> {
  const branch = 'integrated--merge-conflict';
  const worktree = join(repository.clone, '..', 'review');
  repository.git(['worktree', 'add', '--quiet', worktree, branch]);
  runGit(worktree, ['merge', '--no-ff', '--no-edit', 'generated--merge-conflict'], true);
  runGit(worktree, ['checkout', '--theirs', '--', accountsPath]);
  const theirs = F37SdkRepository.readFile(worktree, accountsPath);
  F37SdkRepository.writeFile(
    worktree,
    accountsPath,
    theirs.replace("   * The account's nickname.", customNicknameLine),
  );
  runGit(worktree, ['add', '--', accountsPath]);
  runGit(worktree, ['commit', '--quiet', '--no-edit']);
  repository.git(['worktree', 'remove', worktree]);
  repository.git(['push', '--quiet', 'origin', branch]);
  repository.git(['fetch', '--quiet', 'origin']);
  const closed = await fetch(`${repository.api.origin}/repos/acme/acme-sdk/pulls/1`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ state: 'closed' }),
  });
  expect(closed.status).toBe(200);
}
