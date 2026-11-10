import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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
        .pushFastForward(clonePath, 'origin', ['main'], () => {
          redoCount += 1;
          return Promise.resolve();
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

    it('raises GitCommandFailedException, not a rejection, for a remote that does not exist', async () => {
      const [, clonePath] = createRemoteAndClone('missing');
      const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);

      const failure = await service
        .pushFastForward(clonePath, 'nowhere', ['main'])
        .catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(GitCommandFailedException);
    });
  });
});
