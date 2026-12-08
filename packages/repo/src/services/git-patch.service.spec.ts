import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IChildProcessOutcome, IChildProcessRequest } from '@stainlex/writer-kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { GitCommandService } from './git-command.service.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { GitPatchService } from './git-patch.service.js';

/** Runs every command for real, except that `git patch-id` prints too few ids. */
class ShortPatchIdRunner extends RecordingProcessRunner {
  override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    const real = super.run(request);
    if (!request.args.includes('patch-id')) {
      return real;
    }
    return real.then((outcome) => ({ ...outcome, stdout: '', output: '' }));
  }
}

let scratchDirectory: string;

describe('GitPatchService', () => {
  beforeEach(() => {
    scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-patch-spec-'));
  });

  afterEach(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('raises a typed failure, never a silent drop, when patch-id prints fewer ids than hunks', async () => {
    const repositoryPath = createRepository(scratchDirectory, 'sdk', 'main', [
      ['a.ts', 'one\ntwo\n'],
    ]);
    const first = git(repositoryPath, ['rev-parse', 'HEAD']);
    const second = commitFiles(repositoryPath, [['a.ts', 'ONE\ntwo\n']], 'edit');
    const service = new GitPatchService(
      new GitCommandService(new ShortPatchIdRunner(), gitExecutable),
    );

    await expect(
      service.fingerprintHunks(repositoryPath, first, second, []),
    ).rejects.toBeInstanceOf(GitCommandFailedException);
  });
});
