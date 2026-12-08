import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { GitTagService } from './git-tag.service.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-git-tags-'));

/** A bare remote and a clone of it on `main`, with one commit pushed. */
function createRemoteAndClone(name: string): [clonePath: string, commit: string] {
  const remotePath = join(scratchDirectory, `${name}-remote.git`);
  mkdirSync(remotePath);
  git(remotePath, ['init', '--quiet', '--bare', '--initial-branch=main']);
  const clonePath = createRepository(scratchDirectory, `${name}-clone`, 'main', [['a.txt', '1\n']]);
  git(clonePath, ['remote', 'add', 'origin', remotePath]);
  git(clonePath, ['push', '--quiet', 'origin', 'main']);
  return [clonePath, git(clonePath, ['rev-parse', 'HEAD'])];
}

describe('GitTagService', () => {
  const service = new GitTagService(new RecordingProcessRunner(), gitExecutable);

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('finds no commit for a tag the remote lacks', async () => {
    const [clonePath] = createRemoteAndClone('missing');

    expect(await service.findRemoteTagCommit(clonePath, 'origin', 'v1.0.0')).toBeNull();
  });

  it('pushes a tag to a commit, then finds it there, with no local tag made', async () => {
    const [clonePath, commit] = createRemoteAndClone('push');

    await service.pushTag(clonePath, 'origin', 'v1.0.0', commit);

    expect(await service.findRemoteTagCommit(clonePath, 'origin', 'v1.0.0')).toBe(commit);
    expect(git(clonePath, ['tag', '--list'])).toBe('');
  });

  it('finds the commit an annotated tag points at, not the tag object', async () => {
    const [clonePath, commit] = createRemoteAndClone('annotated');
    git(clonePath, ['tag', '-a', 'v2.0.0', '-m', 'release', commit]);
    git(clonePath, ['push', '--quiet', 'origin', 'v2.0.0']);
    commitFiles(clonePath, [['b.txt', '2\n']], 'second');

    expect(await service.findRemoteTagCommit(clonePath, 'origin', 'v2.0.0')).toBe(commit);
  });
});
