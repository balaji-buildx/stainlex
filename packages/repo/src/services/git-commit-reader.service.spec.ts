import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { mergeReadBatchSize } from '../constants/git-command-limits.constant.js';
import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';
import { GitCommitReaderService } from './git-commit-reader.service.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-git-commit-reader-'));

/** The subject of each hash, oldest first, so a spec reads what was listed rather than hashes. */
function subjectsOf(repositoryPath: string, hashes: readonly string[]): string[] {
  return hashes.map((hash) => git(repositoryPath, ['log', '-1', '--format=%s', hash]));
}

/**
 * Cuts stdout to the request's output limit, keeping the end and flagging the cut, as core's
 * `ChildProcessService` does; the recording runner keeps everything.
 */
class CuttingProcessRunner implements IProcessRunner {
  private readonly inner = new RecordingProcessRunner();

  async run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    const outcome = await this.inner.run(request);
    const limit = request.outputLimitChars;
    if (outcome.stdout.length <= limit) {
      return outcome;
    }
    return { ...outcome, stdout: outcome.stdout.slice(-limit), isOutputCut: true };
  }
}

describe('GitCommitReaderService', () => {
  const reader = new GitCommitReaderService(new RecordingProcessRunner(), gitExecutable);
  let repositoryPath: string;

  beforeAll(() => {
    repositoryPath = createRepository(scratchDirectory, 'sdk', 'next', [['a.txt', 'a\n']]);
    git(repositoryPath, ['tag', 'v0.4.0']);
    commitFiles(repositoryPath, [['b.txt', 'b\n']], 'fix: after the tag');
    git(repositoryPath, ['checkout', '--quiet', '-b', 'generated']);
    commitFiles(repositoryPath, [['g1.txt', 'g1\n']], 'feat!: side one');
    commitFiles(repositoryPath, [['g2.txt', 'g2\n']], 'feat: side two');
    git(repositoryPath, ['checkout', '--quiet', 'next']);
    commitFiles(repositoryPath, [['c.txt', 'c\n']], 'docs: on next');
    git(repositoryPath, ['merge', '--quiet', '--no-ff', '-m', 'Merge generated', 'generated']);
    git(repositoryPath, ['checkout', '--quiet', '-b', 'generated--merge-conflict']);
    commitFiles(repositoryPath, [['r.txt', 'r\n']], 'feat(api): resolved');
    git(repositoryPath, ['checkout', '--quiet', 'next']);
    commitFiles(repositoryPath, [['d.txt', 'd\n']], 'chore: on next again');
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
  });

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('reads a commit message whole, with its body and footers, and not the trailing newline', async () => {
    const message = 'feat(api)!: add thing\n\nA body line.\n\nBREAKING CHANGE: it moved';
    const commit = commitFiles(repositoryPath, [['m.txt', 'm\n']], message);

    await expect(reader.readCommitMessage(repositoryPath, commit)).resolves.toBe(message);
    await expect(reader.readCommitMessage(repositoryPath, 'nope')).rejects.toBeInstanceOf(
      RevisionNotFoundException,
    );
  });

  it('refuses a message longer than the kept output instead of returning its tail', async () => {
    mkdirSync(join(scratchDirectory, 'files'), { recursive: true });
    const messageFile = join(scratchDirectory, 'files', 'long-message.txt');
    writeFileSync(messageFile, `feat: a very long message\n\n${'x'.repeat(30_000)}\n`);
    git(repositoryPath, ['commit', '--quiet', '--allow-empty', '-F', messageFile]);

    const cutting = new GitCommitReaderService(new CuttingProcessRunner(), gitExecutable);

    await expect(cutting.readCommitMessage(repositoryPath, 'HEAD')).rejects.toBeInstanceOf(
      GitCommandFailedException,
    );
    git(repositoryPath, ['reset', '--quiet', '--hard', 'HEAD~1']);
  });

  it('lists the first-parent commits and, for each merge, the commits it brought in, oldest first and once each', async () => {
    const hashes = await reader.listCommitsIncludingMerged(repositoryPath, 'next', 'v0.4.0');

    expect(subjectsOf(repositoryPath, hashes)).toEqual([
      'fix: after the tag',
      'docs: on next',
      'feat!: side one',
      'feat: side two',
      'Merge generated',
      'chore: on next again',
      'feat(api): resolved',
      'Merge pull request #7 from acme/generated--merge-conflict',
      'feat(api)!: add thing',
    ]);
    expect(new Set(hashes).size).toBe(hashes.length);
  });

  it('leaves out what the base already holds, and lists nothing when the tip is the base', async () => {
    const tagged = await reader.listCommitsIncludingMerged(repositoryPath, 'v0.4.0', 'v0.4.0');
    const fromMerge = await reader.listCommitsIncludingMerged(repositoryPath, 'next', 'generated');

    expect(tagged).toEqual([]);
    expect(subjectsOf(repositoryPath, fromMerge)).not.toContain('feat!: side one');
  });

  it('lists the commits of more merges than one batch reads, in order and once each', async () => {
    const manyPath = createRepository(scratchDirectory, 'many', 'next', [['a.txt', 'a\n']]);
    git(manyPath, ['tag', 'v1.0.0']);
    const count = mergeReadBatchSize * 2 + 1;
    for (let index = 1; index <= count; index += 1) {
      git(manyPath, ['checkout', '--quiet', '-b', `side-${String(index)}`, 'next']);
      commitFiles(manyPath, [[`s${String(index)}.txt`, 's\n']], `feat: side ${String(index)}`);
      git(manyPath, ['checkout', '--quiet', 'next']);
      commitFiles(manyPath, [[`n${String(index)}.txt`, 'n\n']], `fix: next ${String(index)}`);
      git(manyPath, [
        'merge',
        '--quiet',
        '--no-ff',
        '-m',
        `Merge ${String(index)}`,
        `side-${String(index)}`,
      ]);
    }

    const hashes = await reader.listCommitsIncludingMerged(manyPath, 'next', 'v1.0.0');

    const expected = Array.from({ length: count }, (_, index) => [
      `fix: next ${String(index + 1)}`,
      `feat: side ${String(index + 1)}`,
      `Merge ${String(index + 1)}`,
    ]).flat();
    expect(subjectsOf(manyPath, hashes)).toEqual(expected);
  });

  it('raises when a revision is missing', async () => {
    await expect(
      reader.listCommitsIncludingMerged(repositoryPath, 'next', 'no-such-tag'),
    ).rejects.toBeInstanceOf(RevisionNotFoundException);
  });
});
