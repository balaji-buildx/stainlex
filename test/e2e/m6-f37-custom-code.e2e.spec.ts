import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { listForcedPushArguments } from '../support/forced-push-arguments.mjs';
import { resolveSuiteScratchRoot, runJson, testTimeoutMs } from './e2e-support.js';
import type { IF37Build } from './interfaces/i-f37-build.js';
import { createdRemotes, F37SdkRepository, remoteTipMoves } from './m6-f37-sdk-repository.js';
import {
  buildSpecVariant,
  listForceLiterals,
  recordedGit,
  runGit,
  writeAcmeWorkspace,
} from './m6-f37-suite-support.js';

/**
 * F37 acceptance 1 to 5 on the TypeScript target, end to end (M6b task 570). The built CLI generates
 * the acme SDK from the acme spec (`00`), from each of the ten spec variants in
 * `test/fixtures/repo/spec-variants` (`01` to `10`, each adding one field to `Account`; `05` also
 * rewords the `nickname` doc line). Acceptances 1, 2 and 5 then commit those builds onto `generated`
 * of a clone of a local bare repository and run the merge chain `build --integrate --push` runs,
 * with the conflict review opened on the scripted GitHub API; every git command those services run
 * is recorded for acceptance 5. Acceptance 3 runs the built `stainlex build --integrate --push`
 * itself, with `keep_files` in `stainless.yml`.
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
      editNicknameOnNext(repository);
      const nextBeforeConflict = repository.git(['rev-parse', 'next']);

      const conflicting = await repository.regenerate(build('05'));

      expect(conflicting.codes).toContain('Repo/ConflictPrOpened');
      expectOneOpenReview(repository);

      const queued: string[] = [];
      for (const variant of ['06', '07']) {
        const paused = await repository.regenerate(build(variant));
        expect(paused.codes, variant).toContain('Repo/IntegrationPaused');
        expect(paused.committedGenerated, variant).not.toBeNull();
        queued.push(paused.committedGenerated ?? '');
      }
      expectOneOpenReview(repository);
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
    'f37-acceptance-3: a keep_files path in stainless.yml that the generator deletes is untouched, with Repo/KeepFileKept',
    async () => {
      const repository = await createSdk();
      const workspace = join(repository.clone, '..', 'workspace');
      const keptPath = 'src/resources/health.ts';
      const runIntegrate = async (isBindingHealth: boolean): Promise<readonly string[]> => {
        writeAcmeWorkspace(workspace, {
          specVariant: '00',
          isBindingHealth,
          typescriptKeys: `, production_repo: acme/acme-sdk, keep_files: [${keptPath}]`,
          outputPath: '../../clone',
        });
        const { result } = await runJson(workspace, [
          'build',
          '--integrate',
          '--push',
          '--skip-tests',
        ]);
        expect(result.error).toBeNull();
        return result.diagnostics.map(({ code }) => code);
      };
      await runIntegrate(true);
      const keptBlob = repository.git(['rev-parse', `generated:${keptPath}`]);
      expect(existsSync(join(build('00').tree, keptPath))).toBe(false);

      const codes = await runIntegrate(false);

      expect(codes).toContain('Repo/KeepFileKept');
      // The built CLI vets the pick with the production check (570-V): the TypeScript writer's
      // `tsc --noEmit` from its check-only configs. It passes; it never lands unvetted.
      for (const code of [
        'Repo/MergeVetFailed',
        'Repo/MergeVetInconclusive',
        'Repo/MergeVetAlreadyFailing',
      ]) {
        expect(codes).not.toContain(code);
      }
      for (const branch of ['generated', 'next']) {
        expect(runGit(repository.remote, ['rev-parse', `${branch}:${keptPath}`]), branch).toBe(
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
    'f37-acceptance-5: never force-push: push arguments, fast-forward tips, and no force literal',
    async () => {
      const repository = await createSdk();
      const ownPushesFrom = recordedGit.listPushArguments().length;
      await repository.regenerate(build('04'));
      editNicknameOnNext(repository);
      await repository.regenerate(build('05'));
      await resolveReview(repository);
      await repository.regenerate(null);

      const pushes = recordedGit.listPushArguments();
      expect(pushes.slice(ownPushesFrom).some((args) => args.includes('--delete'))).toBe(true);
      for (const args of pushes) {
        expect(listForcedPushArguments(args), args.join(' ')).toEqual([]);
      }
      // A fixture precondition, not a product check: the guard is that every push above succeeded
      // against it, and that every tip a regeneration moved on a remote is a fast-forward.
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

/**
 * Rewords the generated `nickname` doc line on `next` by hand: custom code on a line variant 05
 * changes too.
 *
 * @param repository - the SDK repository, integrated up to variant 04.
 */
function editNicknameOnNext(repository: F37SdkRepository): void {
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
}

/**
 * Asserts the scripted API holds exactly one pull request, open, from `generated--merge-conflict`
 * into `integrated--merge-conflict`.
 *
 * @param repository - the SDK repository.
 */
function expectOneOpenReview(repository: F37SdkRepository): void {
  const pulls = repository.api.listPulls('acme', 'acme-sdk');
  expect(pulls.map(({ state, head, base }) => [state, head.ref, base.ref])).toEqual([
    ['open', 'generated--merge-conflict', 'integrated--merge-conflict'],
  ]);
}
