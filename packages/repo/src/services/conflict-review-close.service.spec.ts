import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ConflictReviewMismatchException } from '../exceptions/conflict-review-mismatch.exception.js';
import { ConflictReviewNotResumableException } from '../exceptions/conflict-review-not-resumable.exception.js';
import { CustomCommitAfterResolutionException } from '../exceptions/custom-commit-after-resolution.exception.js';
import { RemoteBranchRewoundException } from '../exceptions/remote-branch-rewound.exception.js';
import { commitFiles, git } from './git-fixture.spec-support.js';
import {
  apiFile,
  assertNoBlindForce,
  build,
  chainRequest,
  cloneRemote,
  collector,
  commitOn,
  createService,
  customFile,
  InterruptedInvariant,
  isOnBranch,
  listCodes,
  listIntegratedTrailers,
  listRemoteBranches,
  mergeReviewOnForge,
  pushCustomCommitOnNext,
  remotePath,
  repositoryPath,
  resetCollector,
  resolveOnForge,
  runner,
  scratchDirectory,
  service,
  setUpChainFixture,
  tearDownChainFixture,
} from './integration-chain-fixture.spec-support.js';

beforeEach(setUpChainFixture);

afterEach(tearDownChainFixture);

/**
 * Stops a resume after it fast-forwarded `next` to the resolution and picked the queue, before the
 * invariant ran: the state a crash leaves.
 */
async function interruptResume(): Promise<void> {
  const interrupted = createService((repository) => new InterruptedInvariant(repository));
  await expect(interrupted.integrate(chainRequest(), collector)).rejects.toThrow('interrupted');
}

describe('ConflictReviewCloseService, closing a review only once origin is closed (ON-45)', () => {
  it('refuses before checking or resetting when a human committed on next after an interrupted resume', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const recordedTip = git(repositoryPath, ['rev-parse', 'next']);
    mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    await interruptResume();
    const human = commitOn('next', [['src/lib/extra.ts', 'export const extra = 1;\n']], 'custom');
    const originBefore = git(remotePath, ['for-each-ref', '--format=%(refname) %(objectname)']);
    resetCollector();

    for (const isPushing of [false, true]) {
      const refusal = service.integrate(chainRequest({ isPushing }), collector);
      await expect(refusal).rejects.toBeInstanceOf(CustomCommitAfterResolutionException);
      await expect(refusal).rejects.toThrow(human);
      await expect(refusal).rejects.not.toThrow(/rewind|reset the integrated branch/);
    }

    expect(listCodes()).toEqual([]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(human);
    expect(git(repositoryPath, ['rev-parse', 'refs/stainlex/review-baseline'])).toBe(recordedTip);
    expect(git(remotePath, ['for-each-ref', '--format=%(refname) %(objectname)'])).toBe(
      originBefore,
    );
  });

  it('never refuses a good resolution on the rerun: the resolution, what was merged into it and the picks pass', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const queued = await build([apiFile('v1', 'v2')], 'build 2');
    const human = cloneRemote('human-d');
    const extra = pushCustomCommitOnNext(human, 'src/lib/extra.ts');
    const resolution = resolveOnForge(human, [apiFile('v1 custom', 'v0')], true);
    await interruptResume();
    resetCollector();

    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual([]);
    expect(listIntegratedTrailers()[0]).toBe(queued);
    expect(git(repositoryPath, ['rev-parse', 'next~1'])).toBe(resolution);
    expect(isOnBranch(extra, 'next')).toBe(true);
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    expect(git(repositoryPath, ['for-each-ref', 'refs/stainlex'])).toBe('');
  });

  it('keeps the review and its record without --push, accepts later custom commits, and closes on a --push run', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    resetCollector();

    await service.integrate(chainRequest({ isPushing: false }), collector);

    expect(listCodes()).toEqual(['Repo/ConflictPrCloseDeferred']);
    expect(collector.list()[0]?.fix).toContain('stainlex build --integrate --push');
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(resolution);
    expect(git(repositoryPath, ['branch', '--list', '*--merge-conflict'])).not.toBe('');
    expect(git(repositoryPath, ['rev-parse', 'refs/stainlex/review-baseline'])).toBe(resolution);
    expect(listRemoteBranches()).toContain('integrated--merge-conflict');

    const human = commitOn('next', [['src/lib/extra.ts', 'export const extra = 1;\n']], 'custom');
    await service.integrate(chainRequest({ isPushing: false }), collector);
    expect(listCodes()).toEqual(['Repo/ConflictPrCloseDeferred', 'Repo/ConflictPrCloseDeferred']);
    resetCollector();

    await service.integrate(chainRequest(), collector);
    await service.integrate(chainRequest({ isPushing: false }), collector);

    expect(listCodes()).toEqual([]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(human);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(human);
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    expect(git(repositoryPath, ['branch', '--list', '*--merge-conflict'])).toBe('');
    expect(git(repositoryPath, ['for-each-ref', 'refs/stainlex'])).toBe('');
    assertNoBlindForce();
  });

  it('closes the review from a fresh clone when origin already holds the resolution on next but still has the review', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    const forge = join(scratchDirectory, 'human');
    git(forge, ['push', '--quiet', 'origin', `${resolution}:refs/heads/next`]);
    const ci = cloneRemote('ci');
    git(ci, ['checkout', '--quiet', '--detach']);
    git(ci, ['branch', 'generated', 'origin/generated']);
    git(ci, ['branch', 'next', 'origin/next']);
    git(ci, ['checkout', '--quiet', 'generated']);
    const second = commitFiles(ci, [apiFile('v1', 'v2')], 'build 2');
    git(ci, ['checkout', '--quiet', '--detach']);
    resetCollector();

    await service.integrate(
      chainRequest({ repositoryPath: ci, committedGenerated: second }),
      collector,
    );

    expect(listCodes()).toEqual([]);
    expect(listRemoteBranches()).toEqual(['generated', 'main', 'next']);
    expect(git(ci, ['rev-parse', 'next~1'])).toBe(resolution);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(git(ci, ['rev-parse', 'next']));
    expect(git(ci, ['show', 'next:src/api.ts'])).toBe(apiFile('v1 custom', 'v2')[1].trim());
    assertNoBlindForce();
  });

  it('refuses, without asking for a rewind, a next that contains a resolution nothing shows as checked', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    git(repositoryPath, ['update-ref', 'refs/heads/next', resolution]);

    const refusal = service.integrate(chainRequest({ isPushing: false }), collector);

    await expect(refusal).rejects.toBeInstanceOf(ConflictReviewNotResumableException);
    await expect(refusal).rejects.toThrow(/git fetch origin/);
    await expect(refusal).rejects.not.toThrow(/rewind|reset the integrated branch/);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(resolution);
  });

  it('asks for a --push run when a new conflict needs a review while the earlier one is kept, then opens it', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const resolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    const second = commitOn('generated', [apiFile('v2', 'v0')], 'build 2');
    resetCollector();

    await expect(
      service.integrate(chainRequest({ isPushing: false, committedGenerated: second }), collector),
    ).rejects.toThrow(/stainlex build --integrate --push/);
    resetCollector();

    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual(['Repo/ConflictPrOpened']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(resolution);
    expect(git(remotePath, ['rev-parse', 'generated--merge-conflict'])).toBe(second);
    expect(git(remotePath, ['rev-parse', 'integrated--merge-conflict^1'])).toBe(resolution);
    assertNoBlindForce();
  });

  it('names git fetch when origin force-pushed a review branch, and moves nothing', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const openingMerge = git(repositoryPath, ['rev-parse', 'integrated--merge-conflict']);
    mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    git(remotePath, ['update-ref', 'refs/heads/integrated--merge-conflict', openingMerge]);
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);

    const refusal = service.integrate(chainRequest(), collector);

    await expect(refusal).rejects.toBeInstanceOf(RemoteBranchRewoundException);
    await expect(refusal).rejects.toThrow(/git fetch origin/);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
    expect(git(remotePath, ['rev-parse', 'integrated--merge-conflict'])).toBe(openingMerge);
  });
});

describe('ConflictReviewCloseService, only a checked resolution is pushed or closed (ON-48)', () => {
  /** A resolution of the conflict that also empties the custom file, which the conflict never listed. */
  const badResolution: ReadonlyArray<[string, string]> = [
    apiFile('v1 custom', 'v0'),
    [customFile[0], ''],
  ];

  it('never pushes an unchecked resolution from a pause, and still checks it once the review reads as merged', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const recordedTip = git(repositoryPath, ['rev-parse', 'next']);
    const resolution = mergeReviewOnForge(badResolution);
    await interruptResume();
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(resolution);
    const forge = join(scratchDirectory, 'human');
    git(forge, ['checkout', '--quiet', 'generated--merge-conflict']);
    commitFiles(forge, [['x.txt', 'x\n']], 'pushed onto the head');
    git(forge, ['push', '--quiet', 'origin', 'generated--merge-conflict']);
    resetCollector();

    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual(['Repo/IntegratedBranchHeldBack', 'Repo/IntegrationPaused']);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(recordedTip);

    git(forge, ['push', '--quiet', 'origin', '--delete', 'generated--merge-conflict']);
    resetCollector();
    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual(['Repo/CustomCodeChanged']);
    expect(collector.list()[0]?.message).toContain(customFile[0]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(recordedTip);
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(recordedTip);
    expect(listRemoteBranches()).toContain('integrated--merge-conflict');
  });

  it('checks against the recorded baseline even when origin/next already contains the resolution', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const recordedTip = git(repositoryPath, ['rev-parse', 'next']);
    const resolution = mergeReviewOnForge(badResolution);
    await interruptResume();
    const forge = join(scratchDirectory, 'human');
    git(forge, ['push', '--quiet', 'origin', `${resolution}:refs/heads/next`]);
    git(repositoryPath, ['fetch', '--quiet', 'origin']);
    resetCollector();

    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual(['Repo/CustomCodeChanged']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(recordedTip);
    expect(listRemoteBranches()).toContain('integrated--merge-conflict');
  });

  it("uses a colleague's follow-up on origin's review base over the older local base, and deletes nothing it did not integrate", async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const merged = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    git(repositoryPath, ['update-ref', 'refs/heads/integrated--merge-conflict', merged]);
    await service.integrate(chainRequest({ isPushing: false }), collector);
    expect(listCodes()).toEqual(['Repo/ConflictPrOpened', 'Repo/ConflictPrCloseDeferred']);
    const forge = join(scratchDirectory, 'human');
    const followUp = commitFiles(
      forge,
      [['src/lib/followup.ts', 'export const followUp = 1;\n']],
      'a follow-up on the review',
    );
    git(forge, ['push', '--quiet', 'origin', 'integrated--merge-conflict']);
    resetCollector();

    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual(['Repo/CustomCodeChanged']);
    expect(collector.list()[0]?.message).toContain('src/lib/followup.ts');
    expect(git(remotePath, ['rev-parse', 'integrated--merge-conflict'])).toBe(followUp);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(merged);
    expect(git(remotePath, ['rev-parse', 'next'])).not.toBe(merged);
    expect(runner.requests.filter(({ args }) => args.includes('--delete'))).toEqual([]);
  });

  it('refuses local and remote tips of one review that have diverged, naming both, and moves nothing', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const remoteTip = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    const localTip = commitOn(
      'integrated--merge-conflict',
      [['notes.md', 'a local resolution\n']],
      'resolved here too',
    );
    const originBefore = git(remotePath, ['for-each-ref', '--format=%(refname) %(objectname)']);
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);

    const refusal = service.integrate(chainRequest(), collector);

    await expect(refusal).rejects.toBeInstanceOf(ConflictReviewMismatchException);
    await expect(refusal).rejects.toThrow(localTip);
    await expect(refusal).rejects.toThrow(remoteTip);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
    expect(git(remotePath, ['for-each-ref', '--format=%(refname) %(objectname)'])).toBe(
      originBefore,
    );
  });

  it('refuses a pick someone amended after an interrupted resume, although it kept its trailer', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const queued = await build([apiFile('v1', 'v2')], 'build 2');
    mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    await interruptResume();
    const pick = git(repositoryPath, ['rev-parse', 'next']);
    expect(git(repositoryPath, ['rev-parse', 'refs/stainlex/review-picks'])).toBe(pick);
    git(repositoryPath, ['checkout', '--quiet', 'next']);
    writeFileSync(join(repositoryPath, 'src/lib/extra.ts'), 'export const extra = 1;\n');
    git(repositoryPath, ['add', '--all']);
    git(repositoryPath, ['commit', '--quiet', '--amend', '--no-edit']);
    const amended = git(repositoryPath, ['rev-parse', 'HEAD']);
    git(repositoryPath, ['checkout', '--quiet', 'main']);
    expect(listIntegratedTrailers()[0]).toBe(queued);
    resetCollector();

    const refusal = service.integrate(chainRequest({ isPushing: false }), collector);

    await expect(refusal).rejects.toBeInstanceOf(CustomCommitAfterResolutionException);
    await expect(refusal).rejects.toThrow(amended);
    expect(listCodes()).toEqual([]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(amended);
  });

  it('names git fetch --prune in the way out, which then works without --push (ON-46)', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    await interruptResume();
    const human = commitOn('next', [['src/lib/extra.ts', 'export const extra = 1;\n']], 'custom');
    await expect(service.integrate(chainRequest({ isPushing: false }), collector)).rejects.toThrow(
      /git fetch --prune origin/,
    );

    const reviewBranches = ['integrated--merge-conflict', 'generated--merge-conflict'];
    git(repositoryPath, ['branch', '--delete', '--force', ...reviewBranches]);
    git(join(scratchDirectory, 'human'), [
      'push',
      '--quiet',
      'origin',
      '--delete',
      ...reviewBranches,
    ]);
    git(repositoryPath, ['fetch', '--quiet', '--prune', 'origin']);
    resetCollector();
    await service.integrate(chainRequest({ isPushing: false }), collector);

    expect(listCodes()).toEqual([]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(human);
  });
});

describe('ConflictReviewCloseService, while a review is open only its close pushes next (ON-52)', () => {
  it('never pushes a second, unchecked resolution from a pause, so a fresh clone still checks it', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const originNext = git(remotePath, ['rev-parse', 'next']);
    const firstResolution = mergeReviewOnForge([apiFile('v1 custom', 'v0')]);
    await service.integrate(chainRequest({ isPushing: false }), collector);
    expect(git(repositoryPath, ['rev-parse', 'refs/stainlex/review-baseline'])).toBe(
      firstResolution,
    );
    const forge = join(scratchDirectory, 'human');
    const followUp = commitFiles(forge, [[customFile[0], '']], 'a follow-up empties custom code');
    git(forge, ['push', '--quiet', 'origin', 'integrated--merge-conflict']);
    git(repositoryPath, ['fetch', '--quiet', 'origin']);
    await interruptResume();
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(followUp);
    git(forge, ['checkout', '--quiet', 'generated--merge-conflict']);
    commitFiles(forge, [['x.txt', 'x\n']], 'pushed onto the head');
    git(forge, ['push', '--quiet', 'origin', 'generated--merge-conflict']);
    resetCollector();

    await service.integrate(chainRequest(), collector);

    expect(listCodes()).toEqual(['Repo/IntegratedBranchHeldBack', 'Repo/IntegrationPaused']);
    expect(collector.list()[0]?.message).toContain("'next' holds commits 'origin' lacks");
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(originNext);

    git(forge, ['push', '--quiet', 'origin', '--delete', 'generated--merge-conflict']);
    const fresh = cloneRemote('fresh');
    git(fresh, ['checkout', '--quiet', '--detach']);
    git(fresh, ['branch', 'generated', 'origin/generated']);
    git(fresh, ['branch', 'next', 'origin/next']);
    resetCollector();
    await service.integrate(chainRequest({ repositoryPath: fresh }), collector);

    expect(listCodes()).toEqual(['Repo/CustomCodeChanged']);
    expect(collector.list()[0]?.message).toContain("move any other change onto 'next'");
    expect(collector.list()[0]?.fix).toContain('git fetch --prune origin');
    expect(git(remotePath, ['rev-parse', 'next'])).toBe(originNext);
    expect(git(remotePath, ['show', 'next:src/lib/custom.ts'])).not.toBe('');
    expect(listRemoteBranches()).toContain('integrated--merge-conflict');
  });

  it('pushes generated and the review branches from a pause, and says nothing when next has nothing unpushed', async () => {
    await build([apiFile('v1', 'v0')], 'build 1');
    const second = commitOn('generated', [apiFile('v1', 'v2')], 'build 2');
    resetCollector();

    await service.integrate(chainRequest({ committedGenerated: second }), collector);

    expect(listCodes()).toEqual(['Repo/IntegrationPaused']);
    expect(git(remotePath, ['rev-parse', 'generated'])).toBe(second);
    const pushes = runner.requests.filter(({ args }) => args.includes('push'));
    expect(pushes.at(-1)?.args.some((argument) => argument.includes('refs/heads/next'))).toBe(
      false,
    );
  });
});
