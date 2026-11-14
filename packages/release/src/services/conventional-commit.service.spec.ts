import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GitCommitReaderService } from '@stainlex/repo';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { messageReadBatchSize } from '../constants/release-commits.constant.js';
import { ConventionalCommitService } from './conventional-commit.service.js';
import { gitExecutable, SpawnProcessRunner } from './spawn-process-runner.spec-support.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-release-'));

/** The identity setup commits are made with, so they need no user git config. */
const setupIdentity: Readonly<Record<string, string>> = {
  GIT_AUTHOR_NAME: 'Spec',
  GIT_AUTHOR_EMAIL: 'spec@example.com',
  GIT_COMMITTER_NAME: 'Spec',
  GIT_COMMITTER_EMAIL: 'spec@example.com',
};

/** Runs one setup git command in the scratch repository and returns its trimmed stdout. */
function git(cwd: string, args: readonly string[]): string {
  const child = spawnSync(gitExecutable, ['-c', 'core.autocrlf=false', ...args], {
    cwd,
    encoding: 'utf8',
    env: setupIdentity,
  });
  expect(child.status, `git ${args.join(' ')}: ${child.stderr}`).toBe(0);
  return child.stdout.trim();
}

function commitFile(cwd: string, name: string, message: string): void {
  mkdirSync(cwd, { recursive: true });
  writeFileSync(join(cwd, name), `${message}\n`);
  git(cwd, ['add', '--all']);
  git(cwd, ['commit', '--quiet', '-m', message]);
}

describe('ConventionalCommitService', () => {
  const service = new ConventionalCommitService(
    new GitCommitReaderService(new SpawnProcessRunner(), gitExecutable),
  );

  describe('parseMessage', () => {
    it('reads a type, a scope and a description', () => {
      expect(service.parseMessage('feat(api): add messages.create')).toEqual({
        type: 'feat',
        scope: 'api',
        isBreaking: false,
        description: 'add messages.create',
        footers: [],
      });
    });

    it('reads a type alone, and lower-cases it', () => {
      expect(service.parseMessage('Fix: stop the retry loop')).toMatchObject({
        type: 'fix',
        scope: null,
      });
    });

    it('marks a ! before the colon breaking, with or without a scope', () => {
      expect(service.parseMessage('feat!: drop v1')).toMatchObject({
        type: 'feat',
        isBreaking: true,
      });
      expect(service.parseMessage('feat(api)!: drop v1')).toMatchObject({
        scope: 'api',
        isBreaking: true,
      });
    });

    it('marks a BREAKING CHANGE or BREAKING-CHANGE footer breaking and keeps it as a footer', () => {
      const spaced = service.parseMessage(
        'fix: tighten\n\nBody text.\n\nBREAKING CHANGE: ids are strings',
      );
      const hyphenated = service.parseMessage('fix: tighten\n\nBREAKING-CHANGE: ids are strings');

      expect(spaced?.isBreaking).toBe(true);
      expect(spaced?.footers).toEqual([{ key: 'BREAKING CHANGE', value: 'ids are strings' }]);
      expect(hyphenated?.isBreaking).toBe(true);
    });

    it('finds a BREAKING CHANGE footer that a sign-off paragraph follows, as `git commit -s` writes it', () => {
      const parsed = service.parseMessage(
        'fix: x\n\nBREAKING CHANGE: y\n\nSigned-off-by: Ada <ada@example.com>',
      );

      expect(parsed?.isBreaking).toBe(true);
      expect(parsed?.footers).toEqual([
        { key: 'BREAKING CHANGE', value: 'y' },
        { key: 'Signed-off-by', value: 'Ada <ada@example.com>' },
      ]);
    });

    it('keeps a multi-paragraph BREAKING CHANGE value, and finds one after body prose', () => {
      const parsed = service.parseMessage(
        'feat: x\n\nProse.\n\nBREAKING CHANGE: first\n\nsecond paragraph\n\nRefs #3',
      );

      expect(parsed?.footers).toEqual([
        { key: 'BREAKING CHANGE', value: 'first\nsecond paragraph' },
        { key: 'Refs', value: '#3' },
      ]);
    });

    it('reads the footers of the last paragraph: a # form and a continuation line', () => {
      const parsed = service.parseMessage(
        'feat: add\n\nBody.\n\nRefs #12\nReviewed-by: Ada\nCo-Authored-By: Bo <bo@example.com>\n  and more',
      );

      expect(parsed?.footers).toEqual([
        { key: 'Refs', value: '#12' },
        { key: 'Reviewed-by', value: 'Ada' },
        { key: 'Co-Authored-By', value: 'Bo <bo@example.com>\nand more' },
      ]);
      expect(parsed?.isBreaking).toBe(false);
    });

    it('does not read prose, or the subject line, as a footer', () => {
      const prose = service.parseMessage('feat: add\n\nNote: this is prose.\n\nMore prose here.');
      const breakingProse = service.parseMessage('fix: x\n\nBREAKING CHANGE in prose, no colon.');

      expect(prose?.footers).toEqual([]);
      expect(service.parseMessage('feat: a: b')?.footers).toEqual([]);
      expect(breakingProse?.isBreaking).toBe(false);
    });

    it('returns null for a message that is not a Conventional Commit', () => {
      expect(service.parseMessage("Merge branch 'generated' into next")).toBeNull();
      expect(service.parseMessage('Update README')).toBeNull();
      expect(service.parseMessage('feat:missing space')).toBeNull();
      expect(service.parseMessage('')).toBeNull();
    });

    it('reads CRLF line endings', () => {
      expect(service.parseMessage('feat: add\r\n\r\nBREAKING CHANGE: gone')?.isBreaking).toBe(true);
    });
  });

  describe('listCommitsSince', () => {
    let repositoryPath: string;

    beforeAll(() => {
      repositoryPath = join(scratchDirectory, 'sdk');
      mkdirSync(repositoryPath);
      git(repositoryPath, ['init', '--quiet', '--initial-branch=next']);
      commitFile(repositoryPath, 'a.txt', 'feat: before the tag');
      git(repositoryPath, ['tag', 'v0.4.0']);
      commitFile(repositoryPath, 'b.txt', 'fix(core): after the tag');
      git(repositoryPath, ['checkout', '--quiet', '-b', 'generated']);
      commitFile(repositoryPath, 'g1.txt', 'feat!: side branch one');
      commitFile(repositoryPath, 'g2.txt', 'feat: side branch two');
      git(repositoryPath, ['checkout', '--quiet', 'next']);
      commitFile(repositoryPath, 'c.txt', 'docs: on next');
      git(repositoryPath, [
        'merge',
        '--quiet',
        '--no-ff',
        '-m',
        "Merge branch 'generated'",
        'generated',
      ]);
      git(repositoryPath, ['checkout', '--quiet', '-b', 'generated--merge-conflict']);
      commitFile(repositoryPath, 'r.txt', 'feat(api): resolved by the conflict review');
      git(repositoryPath, ['checkout', '--quiet', 'next']);
      commitFile(repositoryPath, 'd.txt', 'chore: housekeeping\n\nBREAKING CHANGE: reshaped');
      git(repositoryPath, [
        'merge',
        '--quiet',
        '--no-ff',
        '-s',
        'ours',
        '-m',
        'Merge pull request #7 from acme/generated--merge-conflict',
        'generated--merge-conflict',
      ]);
      commitFile(repositoryPath, 'e.txt', 'Update README');
    });

    afterAll(() => {
      rmSync(scratchDirectory, { recursive: true, force: true });
    });

    it('counts a merged branch once, not zero times: the side branch and the conflict-review merge (-s ours) bring their commits in', async () => {
      const commits = await service.listCommitsSince(repositoryPath, 'next', 'v0.4.0');

      expect(commits.map((commit) => `${commit.type}:${commit.description}`)).toEqual([
        'fix:after the tag',
        'docs:on next',
        'feat:side branch one',
        'feat:side branch two',
        'chore:housekeeping',
        'feat:resolved by the conflict review',
      ]);
      const breaking = commits.filter((commit) => commit.isBreaking);
      expect(breaking.map((commit) => commit.description)).toEqual([
        'side branch one',
        'housekeeping',
      ]);
    });

    it('names each commit by its full hash, as the changelog links it', async () => {
      const commits = await service.listCommitsSince(repositoryPath, 'next', 'v0.4.0');

      const fixHash = git(repositoryPath, ['log', '--format=%H', '--grep=after the tag']);
      expect(commits[0]?.sha).toBe(fixHash);
      expect(commits.every((commit) => /^[0-9a-f]{40}$/.test(commit.sha))).toBe(true);
    });

    it('returns an empty list when the tip is the tag', async () => {
      await expect(service.listCommitsSince(repositoryPath, 'v0.4.0', 'v0.4.0')).resolves.toEqual(
        [],
      );
    });

    it('reads a history longer than one batch, in order', async () => {
      const longPath = join(scratchDirectory, 'long');
      mkdirSync(longPath);
      git(longPath, ['init', '--quiet', '--initial-branch=next']);
      commitFile(longPath, 'seed.txt', 'chore: seed');
      git(longPath, ['tag', 'v1.0.0']);
      const count = messageReadBatchSize * 2 + 3;
      for (let index = 1; index <= count; index += 1) {
        commitFile(longPath, `f${String(index)}.txt`, `fix: change ${String(index)}`);
      }

      const commits = await service.listCommitsSince(longPath, 'next', 'v1.0.0');

      expect(commits.map((commit) => commit.description)).toEqual(
        Array.from({ length: count }, (_, index) => `change ${String(index + 1)}`),
      );
    });
  });
});
