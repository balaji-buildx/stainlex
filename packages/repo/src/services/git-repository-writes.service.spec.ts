import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { gitIdentityEnvironment } from '../constants/git-identity.constant.js';
import { RevertStatus } from '../enums/revert-status.enum.js';
import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { PushRejectedException } from '../exceptions/push-rejected.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { GitRepositoryService } from './git-repository.service.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-git-writes-'));

/**
 * Creates a bare remote that refuses non-fast-forward updates, and a clone of it on `main`.
 *
 * @param name - the directory name prefix of both, under the scratch directory.
 * @returns the bare remote's path, then the clone's path.
 */
function createRemoteAndClone(name: string): [remotePath: string, clonePath: string] {
  const remotePath = join(scratchDirectory, `${name}-remote.git`);
  mkdirSync(remotePath);
  git(remotePath, ['init', '--quiet', '--bare', '--initial-branch=main']);
  git(remotePath, ['config', 'receive.denyNonFastForwards', 'true']);
  const clonePath = createRepository(scratchDirectory, `${name}-clone`, 'main', [['a.txt', '1\n']]);
  git(clonePath, ['remote', 'add', 'origin', remotePath]);
  return [remotePath, clonePath];
}

describe('GitRepositoryService writes', () => {
  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  describe('commitTree', () => {
    let repositoryPath: string;
    let treeDirectory: string;
    let nextTip: string;

    beforeAll(() => {
      repositoryPath = createRepository(scratchDirectory, 'commit', 'main', [['user.txt', 'u\n']]);
      git(repositoryPath, ['branch', 'next']);
      nextTip = git(repositoryPath, ['rev-parse', 'next']);
      writeFileSync(join(repositoryPath, 'user.txt'), 'edited by the user\n');
      treeDirectory = join(scratchDirectory, 'commit-tree');
      mkdirSync(join(treeDirectory, 'src'), { recursive: true });
      writeFileSync(join(treeDirectory, 'src', 'client.ts'), 'export const a = 1;\n');
    });

    it('commits the tree on the branch, leaves the checkout untouched and removes the scratch worktree', async () => {
      const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);
      const mainBefore = git(repositoryPath, ['rev-parse', 'main']);

      const commit = await service.commitTree(repositoryPath, 'next', treeDirectory, {
        text: 'feat: generated\n\nbody',
        trailers: [
          { key: 'Run', value: '7' },
          { key: 'Seed', value: 'x' },
        ],
      });

      expect(commit).toBe(git(repositoryPath, ['rev-parse', 'next']));
      expect(git(repositoryPath, ['rev-parse', 'next^'])).toBe(nextTip);
      expect(git(repositoryPath, ['ls-tree', '-r', '--name-only', 'next'])).toBe('src/client.ts');
      expect(git(repositoryPath, ['log', '-1', '--format=%B', 'next'])).toBe(
        'feat: generated\n\nbody\n\nRun: 7\nSeed: x',
      );
      expect(git(repositoryPath, ['rev-parse', 'main'])).toBe(mainBefore);
      expect(git(repositoryPath, ['symbolic-ref', 'HEAD'])).toBe('refs/heads/main');
      expect(git(repositoryPath, ['status', '--porcelain'])).toBe('M user.txt');
      expect(readFileSync(join(repositoryPath, 'user.txt'), 'utf8')).toBe('edited by the user\n');
      expect(git(repositoryPath, ['worktree', 'list', '--porcelain'])).not.toMatch(
        /stainlex-git-worktree-/,
      );
      expect(git(repositoryPath, ['worktree', 'list'])).not.toContain('\n');
    });

    it('returns null and moves nothing when the tree equals the branch tip', async () => {
      const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);
      const tipBefore = git(repositoryPath, ['rev-parse', 'next']);

      const commit = await service.commitTree(repositoryPath, 'next', treeDirectory, {
        text: 'again',
        trailers: [],
      });

      expect(commit).toBeNull();
      expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(tipBefore);
      expect(git(repositoryPath, ['worktree', 'list'])).not.toContain('\n');
    });

    it('refuses a branch that is checked out, and raises for a missing one', async () => {
      const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);
      const message = { text: 'x', trailers: [] };

      const checkedOut = await service
        .commitTree(repositoryPath, 'main', treeDirectory, message)
        .catch((error: unknown) => error);
      const missing = await service
        .commitTree(repositoryPath, 'absent', treeDirectory, message)
        .catch((error: unknown) => error);

      expect(checkedOut).toBeInstanceOf(GitCommandFailedException);
      expect(missing).toBeInstanceOf(RevisionNotFoundException);
      expect(git(repositoryPath, ['worktree', 'list'])).not.toContain('\n');
    });
  });

  describe('revertCommit', () => {
    let repositoryPath: string;
    let picked: string;

    beforeAll(() => {
      repositoryPath = createRepository(scratchDirectory, 'revert', 'main', [
        ['a.txt', 'one\n'],
        ['b.txt', 'two\n'],
      ]);
      picked = commitFiles(repositoryPath, [['a.txt', 'ONE\n']], 'adopt');
      git(repositoryPath, ['branch', 'later']);
      git(repositoryPath, ['branch', 'clash']);
      git(repositoryPath, ['branch', 'undone']);
      git(repositoryPath, ['checkout', '--quiet', 'undone']);
      commitFiles(repositoryPath, [['a.txt', 'one\n']], 'undoes adopt by hand');
      git(repositoryPath, ['checkout', '--quiet', 'later']);
      commitFiles(repositoryPath, [['b.txt', 'TWO\n']], 'custom after adopt');
      git(repositoryPath, ['checkout', '--quiet', 'clash']);
      commitFiles(repositoryPath, [['a.txt', 'One edited\n']], 'edits the same line');
      git(repositoryPath, ['checkout', '--quiet', 'main']);
    });

    it('commits the inverse of one commit on a branch, keeping the commits after it', async () => {
      const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);
      const laterTip = git(repositoryPath, ['rev-parse', 'later']);

      const outcome = await service.revertCommit(repositoryPath, 'later', picked, {
        text: 'chore(internal): revert',
        trailers: [],
      });

      expect(outcome).toEqual({
        status: RevertStatus.reverted,
        commit: git(repositoryPath, ['rev-parse', 'later']),
      });
      expect(git(repositoryPath, ['rev-parse', `${outcome.commit ?? ''}^`])).toBe(laterTip);
      expect(git(repositoryPath, ['show', 'later:a.txt'])).toBe('one');
      expect(git(repositoryPath, ['show', 'later:b.txt'])).toBe('TWO');
      expect(git(repositoryPath, ['log', '-1', '--format=%s', 'later'])).toBe(
        'chore(internal): revert',
      );
      expect(git(repositoryPath, ['worktree', 'list'])).not.toContain('\n');
    });

    it.each([
      ['conflicts', 'clash', RevertStatus.conflicted],
      ['is already absent from the branch', 'undone', RevertStatus.nothingToRevert],
    ])('commits nothing and moves nothing when the inverse %s', async (_case, branch, status) => {
      const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);
      const tip = git(repositoryPath, ['rev-parse', branch]);

      const outcome = await service.revertCommit(repositoryPath, branch, picked, {
        text: 'chore(internal): revert',
        trailers: [],
      });

      expect(outcome).toEqual({ status, commit: null });
      expect(git(repositoryPath, ['rev-parse', branch])).toBe(tip);
      expect(git(repositoryPath, ['worktree', 'list'])).not.toContain('\n');
    });
  });

  describe('fetch and pushFastForward', () => {
    it('fetches the remote, and pushes a fast-forward', async () => {
      const [remotePath, clonePath] = createRemoteAndClone('ff');
      const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);
      await service.pushFastForward(clonePath, 'origin', ['main']);
      const second = commitFiles(clonePath, [['a.txt', '2\n']], 'second');

      await service.pushFastForward(clonePath, 'origin', ['main']);
      const other = createRepository(scratchDirectory, 'ff-other', 'main', [['x', 'x\n']]);
      git(other, ['remote', 'add', 'origin', remotePath]);
      await service.fetch(other, 'origin');

      expect(git(remotePath, ['rev-parse', 'main'])).toBe(second);
      expect(git(other, ['rev-parse', 'refs/remotes/origin/main'])).toBe(second);
    });

    it('never builds a force push, and raises Repo/PushRejected on the third rejection', async () => {
      const [remotePath, clonePath] = createRemoteAndClone('rewrite');
      const runner = new RecordingProcessRunner();
      const service = new GitRepositoryService(runner, gitExecutable);
      await service.pushFastForward(clonePath, 'origin', ['main']);
      const remoteTip = git(remotePath, ['rev-parse', 'main']);
      git(clonePath, ['commit', '--quiet', '--amend', '-m', 'rewritten']);
      let redoCount = 0;

      const failure = await service
        .pushFastForward(clonePath, 'origin', ['main'], {
          redoStep: () => {
            redoCount += 1;
            return Promise.resolve();
          },
        })
        .catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(PushRejectedException);
      expect(failure).toMatchObject({ code: 'pushRejected', exitCode: 1, attempts: 3 });
      expect(redoCount).toBe(2);
      expect(git(remotePath, ['rev-parse', 'main'])).toBe(remoteTip);
      const pushes = runner.requests.filter((request) => request.args.includes('push'));
      expect(pushes).toHaveLength(4);
      for (const request of runner.requests) {
        expect(request.args.filter((token) => /^(--force|\+)/.test(token))).toEqual([]);
      }
      expect(pushes[0]?.args.slice(-2)).toEqual(['origin', 'refs/heads/main:refs/heads/main']);
    });

    it('pushes nothing at all with isAtomic when the remote refuses one of the branches', async () => {
      const [remotePath, clonePath] = createRemoteAndClone('atomic');
      const runner = new RecordingProcessRunner();
      const service = new GitRepositoryService(runner, gitExecutable);
      git(clonePath, ['branch', 'side']);
      await service.pushFastForward(clonePath, 'origin', ['main', 'side']);
      const remoteMain = git(remotePath, ['rev-parse', 'main']);
      commitFiles(clonePath, [['a.txt', '2\n']], 'main moves on');
      git(clonePath, ['checkout', '--quiet', 'side']);
      git(clonePath, ['commit', '--quiet', '--amend', '-m', 'side rewritten']);
      git(clonePath, ['checkout', '--quiet', 'main']);

      const failure = await service
        .pushFastForward(clonePath, 'origin', ['main', 'side'], { isAtomic: true })
        .catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(PushRejectedException);
      expect(git(remotePath, ['rev-parse', 'main'])).toBe(remoteMain);
      const pushes = runner.requests.filter((request) => request.args.includes('push'));
      expect(pushes.at(-1)?.args.slice(-5)).toEqual([
        'push',
        '--atomic',
        'origin',
        'refs/heads/main:refs/heads/main',
        'refs/heads/side:refs/heads/side',
      ]);
    });

    it.each([
      ['a remote name that is not configured', 'nowhere'],
      ['an unreachable remote URL', 'dead'],
    ])('tries once and raises GitCommandFailedException for %s', async (_label, remote) => {
      const [, clonePath] = createRemoteAndClone(`failing-${remote}`);
      git(clonePath, ['remote', 'add', 'dead', join(scratchDirectory, 'no-such-remote.git')]);
      const runner = new RecordingProcessRunner();
      const service = new GitRepositoryService(runner, gitExecutable);
      let redoCount = 0;

      const failure = await service
        .pushFastForward(clonePath, remote, ['main'], {
          redoStep: () => {
            redoCount += 1;
            return Promise.resolve();
          },
        })
        .catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(GitCommandFailedException);
      expect(failure).not.toBeInstanceOf(PushRejectedException);
      expect(runner.requests.filter((request) => request.args.includes('push'))).toHaveLength(1);
      expect(runner.requests.filter((request) => request.args.includes('fetch'))).toHaveLength(0);
      expect(redoCount).toBe(0);
    });
  });

  describe('isolation', () => {
    it('runs every command with a pinned locale', async () => {
      const [, clonePath] = createRemoteAndClone('locale');
      const runner = new RecordingProcessRunner({ LC_ALL: 'de_DE.UTF-8' });
      const service = new GitRepositoryService(runner, gitExecutable);

      await service.resolveRevision(clonePath, 'main');
      await service.pushFastForward(clonePath, 'origin', ['main']);

      expect(runner.requests.length).toBeGreaterThan(1);
      for (const request of runner.requests) {
        expect(request.environment).toMatchObject({ LC_ALL: 'C', LANGUAGE: 'C' });
      }
    });

    it('commits without running the repository hooks', async () => {
      const repositoryPath = createRepository(scratchDirectory, 'hooks', 'main', [
        ['a.txt', '1\n'],
      ]);
      git(repositoryPath, ['branch', 'generated']);
      const markerPath = join(scratchDirectory, 'hook-ran');
      const treeDirectory = join(scratchDirectory, 'hooks-tree');
      mkdirSync(treeDirectory);
      writeFileSync(join(treeDirectory, 'a.txt'), '2\n');
      for (const hook of ['pre-commit', 'commit-msg', 'post-checkout', 'reference-transaction']) {
        writeFileSync(
          join(repositoryPath, '.git', 'hooks', hook),
          `#!/bin/sh\necho ran >> '${markerPath.split(sep).join('/')}'\nexit 1\n`,
          { mode: 0o755 },
        );
      }
      const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);

      const commit = await service.commitTree(repositoryPath, 'generated', treeDirectory, {
        text: 'generated',
        trailers: [],
      });

      expect(commit).toBe(git(repositoryPath, ['rev-parse', 'generated']));
      expect(existsSync(markerPath)).toBe(false);
      writeFileSync(join(repositoryPath, 'a.txt'), '3\n');
      git(repositoryPath, ['add', 'a.txt']);
      const control = spawnSync(
        gitExecutable,
        ['-c', 'core.autocrlf=false', 'commit', '--quiet', '-m', 'control'],
        { cwd: repositoryPath, env: { ...gitIdentityEnvironment }, encoding: 'utf8' },
      );
      expect(control.status).not.toBe(0);
      expect(existsSync(markerPath)).toBe(true);
    });
  });
});
