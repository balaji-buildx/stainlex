import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { GitRepositoryService } from './git-repository.service.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-git-history-'));

describe('GitHistoryService reads for the export check', () => {
  let repositoryPath: string;
  let keptCommit: string;
  let pendingCommit: string;
  const { history } = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);

  beforeAll(() => {
    repositoryPath = createRepository(scratchDirectory, 'sdk', 'generated', [
      ['api.md', '# API\n'],
    ]);
    keptCommit = commitFiles(repositoryPath, [['src/a.ts', 'export const a = 1;\n']], 'kept');
    pendingCommit = commitFiles(repositoryPath, [['src/b.ts', 'export const b = 2;\n']], 'pending');
    git(repositoryPath, ['checkout', '--quiet', '-b', 'next', 'generated~2']);
    git(repositoryPath, ['cherry-pick', keptCommit]);
    git(repositoryPath, ['tag', 'v1.0.0']);
    git(repositoryPath, ['tag', 'v1.1.0']);
  });

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('lists only the commits cherry marks +', async () => {
    await expect(
      history.listUnintegratedCommits(repositoryPath, 'next', 'generated'),
    ).resolves.toEqual([pendingCommit]);
    await expect(
      history.listUnintegratedCommits(repositoryPath, 'generated', 'next'),
    ).resolves.toEqual([]);
  });

  it('refuses an unknown revision for git cherry', async () => {
    const failure = await history
      .listUnintegratedCommits(repositoryPath, '--all', 'generated')
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(RevisionNotFoundException);
  });

  it('lists tags and the names at a revision root', async () => {
    await expect(history.listTags(repositoryPath)).resolves.toEqual(['v1.0.0', 'v1.1.0']);
    await expect(history.listRootEntries(repositoryPath, 'v1.0.0')).resolves.toEqual([
      'api.md',
      'src',
    ]);
  });

  it('reads a file from the object store, and gives null for a missing file or a directory', async () => {
    await expect(history.readFileAt(repositoryPath, 'generated', 'src/b.ts')).resolves.toBe(
      'export const b = 2;\n',
    );
    await expect(history.readFileAt(repositoryPath, 'next', 'src/b.ts')).resolves.toBeNull();
    await expect(history.readFileAt(repositoryPath, 'next', 'src')).resolves.toBeNull();
  });

  it('lists the entries of a directory at a revision, empty for a missing one', async () => {
    await expect(history.listDirectoryEntries(repositoryPath, 'next', 'src')).resolves.toEqual([
      'a.ts',
    ]);
    await expect(history.listDirectoryEntries(repositoryPath, 'next', 'absent')).resolves.toEqual(
      [],
    );
  });

  it('lists local branches and remote-tracking branches, never the remote HEAD', async () => {
    const clonePath = join(scratchDirectory, 'clone');
    git(scratchDirectory, ['clone', '--quiet', repositoryPath, clonePath]);

    await expect(history.listBranchRefs(repositoryPath)).resolves.toEqual([
      'refs/heads/generated',
      'refs/heads/next',
    ]);
    await expect(history.listBranchRefs(clonePath)).resolves.toEqual([
      'refs/heads/next',
      'refs/remotes/origin/generated',
      'refs/remotes/origin/next',
    ]);
  });

  it('refuses a plain directory inside a repository instead of reading the parent', async () => {
    const insideRepository = join(repositoryPath, 'src');

    await expect(history.listBranchRefs(insideRepository)).rejects.toBeInstanceOf(
      GitCommandFailedException,
    );
  });

  it('reads a bare mirror', async () => {
    const mirrorPath = join(scratchDirectory, 'mirror.git');
    git(scratchDirectory, ['clone', '--quiet', '--mirror', repositoryPath, mirrorPath]);

    await expect(history.listTags(mirrorPath)).resolves.toEqual(['v1.0.0', 'v1.1.0']);
    await expect(history.readFileAt(mirrorPath, 'refs/heads/next', 'api.md')).resolves.toBe(
      '# API\n',
    );
  });
});
