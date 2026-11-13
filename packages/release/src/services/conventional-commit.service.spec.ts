import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GitRepositoryService } from '@stainlex/repo';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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
    new GitRepositoryService(new SpawnProcessRunner(), gitExecutable),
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
      commitFile(repositoryPath, 'd.txt', 'chore: housekeeping\n\nBREAKING CHANGE: reshaped');
      commitFile(repositoryPath, 'e.txt', 'Update README');
    });

    afterAll(() => {
      rmSync(scratchDirectory, { recursive: true, force: true });
    });

    it('reads the first-parent commits after the tag, oldest first, counting a merged branch once and skipping what is not conventional', async () => {
      const commits = await service.listCommitsSince(repositoryPath, 'next', 'v0.4.0');

      expect(commits.map((commit) => `${commit.type}:${commit.description}`)).toEqual([
        'fix:after the tag',
        'docs:on next',
        'chore:housekeeping',
      ]);
      expect(commits[2]?.isBreaking).toBe(true);
    });

    it('returns an empty list when the tip is the tag', async () => {
      await expect(service.listCommitsSince(repositoryPath, 'v0.4.0', 'v0.4.0')).resolves.toEqual(
        [],
      );
    });
  });
});
