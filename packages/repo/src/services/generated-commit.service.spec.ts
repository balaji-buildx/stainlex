import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { KeepFilePathInvalidException } from '../exceptions/keep-file-path-invalid.exception.js';
import type { IGeneratedCommitRequest } from '../interfaces/i-generated-commit-request.js';
import { GeneratedCommitService } from './generated-commit.service.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { GitRepositoryService } from './git-repository.service.js';

const specHash = '0123456789abcdef0123456789abcdef';
const configHash = 'fedcba9876543210fedcba9876543210';

let scratchDirectory: string;
let repositoryPath: string;
let service: GeneratedCommitService;
let collector: DiagnosticCollector;

/**
 * Writes a generator output directory.
 *
 * @param name - the directory's name under the scratch directory.
 * @param files - each file's path and content.
 * @returns the directory.
 */
function writeTree(name: string, files: ReadonlyArray<[string, string]>): string {
  const directory = join(scratchDirectory, name);
  for (const [path, content] of files) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), content);
  }
  return directory;
}

/**
 * Builds a request for the `generated` branch.
 *
 * @param treeDirectory - the generator's output.
 * @param overrides - fields that differ from the defaults.
 * @returns the request.
 */
function requestFor(
  treeDirectory: string,
  overrides: Partial<IGeneratedCommitRequest> = {},
): IGeneratedCommitRequest {
  return {
    repositoryPath,
    branch: 'generated',
    treeDirectory,
    target: 'typescript',
    keepFiles: [],
    specHash,
    configHash,
    generatorVersion: '1.2.3',
    ...overrides,
  };
}

/**
 * Reads a blob's raw bytes as a string.
 *
 * @param revisionPath - `<revision>:<path>`.
 * @returns its content, not trimmed.
 */
function readBlob(revisionPath: string): string {
  const child = spawnSync(gitExecutable, ['show', revisionPath], {
    cwd: repositoryPath,
    encoding: 'utf8',
  });
  return child.stdout;
}

/**
 * Parses a message's trailers with `git interpret-trailers --parse`.
 *
 * @param message - the commit message.
 * @returns the trailer lines, trimmed.
 */
function parseTrailers(message: string): string {
  const child = spawnSync(gitExecutable, ['interpret-trailers', '--parse'], {
    input: message,
    encoding: 'utf8',
  });
  return child.stdout.trim();
}

describe('GeneratedCommitService', () => {
  beforeEach(() => {
    scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-generated-commit-spec-'));
    repositoryPath = createRepository(scratchDirectory, 'repo', 'main', [['seed.txt', 's\n']]);
    git(repositoryPath, ['branch', 'generated']);
    service = new GeneratedCommitService(
      new GitRepositoryService(new RecordingProcessRunner(), gitExecutable),
    );
    collector = new DiagnosticCollector(diagnosticCatalogue);
  });

  afterEach(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('writes trailers that git parses back, and commits nothing for identical inputs', async () => {
    const tree = writeTree('out', [['src/a.ts', 'a\n']]);

    const commit = await service.commit(requestFor(tree), collector);
    const again = await service.commit(requestFor(tree), collector);

    expect(commit).toBe(git(repositoryPath, ['rev-parse', 'generated']));
    expect(again).toBeNull();
    const message = git(repositoryPath, ['log', '-1', '--format=%B', 'generated']);
    expect(parseTrailers(message)).toBe(
      `Stainlex-Generator: 1.2.3\nStainlex-Spec-Hash: ${specHash}\nStainlex-Config-Hash: ${configHash}`,
    );
    expect(git(repositoryPath, ['rev-list', '--count', 'generated'])).toBe('2');
  });

  it('commits again when the output and one of the three values change', async () => {
    const tree = writeTree('out', [['src/a.ts', 'a\n']]);
    await service.commit(requestFor(tree), collector);

    const changedTree = writeTree('out2', [['src/a.ts', 'b\n']]);

    const next = await service.commit(
      requestFor(changedTree, { generatorVersion: '1.2.4' }),
      collector,
    );

    expect(next).toBe(git(repositoryPath, ['rev-parse', 'generated']));
    expect(git(repositoryPath, ['log', '-1', '--format=%s', 'generated'])).toBe(
      'chore: update generated SDK',
    );
    expect(parseTrailers(git(repositoryPath, ['log', '-1', '--format=%B', 'generated']))).toContain(
      'Stainlex-Generator: 1.2.4',
    );
  });

  it('keeps a keep_files path the generator deleted, byte-identical, and raises the note', async () => {
    git(repositoryPath, ['checkout', '--quiet', '-b', 'scratch']);
    commitFiles(repositoryPath, [['custom/keep.bin', 'kept\r\nbytes\n']], 'add keep');
    git(repositoryPath, ['branch', '--force', 'generated', 'scratch']);
    git(repositoryPath, ['checkout', '--quiet', 'main']);
    const tree = writeTree('out', [['src/a.ts', 'a\n']]);

    await service.commit(requestFor(tree, { keepFiles: ['custom/keep.bin'] }), collector);

    const kept = readBlob('generated:custom/keep.bin');
    expect(kept).toBe('kept\r\nbytes\n');
    const notes = collector.list().filter((d) => d.code === 'Repo/KeepFileKept');
    expect(notes.map((d) => d.message)).toEqual([expect.stringContaining('custom/keep.bin')]);
    expect(git(repositoryPath, ['ls-tree', '-r', '--name-only', 'generated'])).toContain(
      'src/a.ts',
    );
  });

  it('never overwrites a keep_files path or examples/ with generator output', async () => {
    git(repositoryPath, ['checkout', '--quiet', '-b', 'scratch']);
    commitFiles(
      repositoryPath,
      [
        ['keep.txt', 'mine\n'],
        ['examples/foo.ts', 'example\n'],
      ],
      'add kept',
    );
    git(repositoryPath, ['branch', '--force', 'generated', 'scratch']);
    git(repositoryPath, ['checkout', '--quiet', 'main']);
    const tree = writeTree('out', [
      ['keep.txt', 'generator\n'],
      ['examples/foo.ts', 'generator\n'],
    ]);

    await service.commit(requestFor(tree, { keepFiles: ['keep.txt'] }), collector);

    expect(readBlob('generated:keep.txt')).toBe('mine\n');
    expect(readBlob('generated:examples/foo.ts')).toBe('example\n');
    expect(readFileSync(join(tree, 'keep.txt'), 'utf8')).toBe('generator\n');
    const messages = collector.list().map((d) => d.message);
    expect(messages).toHaveLength(2);
  });

  it('raises no note for a kept path the generator wrote identically, examples/ included', async () => {
    git(repositoryPath, ['checkout', '--quiet', '-b', 'scratch']);
    commitFiles(
      repositoryPath,
      [
        ['keep.txt', 'same\n'],
        ['examples/foo.ts', 'same\n'],
        ['dir/x.txt', 'x\n'],
      ],
      'add kept',
    );
    git(repositoryPath, ['branch', '--force', 'generated', 'scratch']);
    git(repositoryPath, ['checkout', '--quiet', 'main']);
    const tree = writeTree('out', [
      ['keep.txt', 'same\n'],
      ['examples/foo.ts', 'same\n'],
      ['dir/x.txt', 'x\n'],
      ['src/a.ts', 'a\n'],
    ]);

    await service.commit(requestFor(tree, { keepFiles: ['keep.txt', 'dir'] }), collector);

    expect(collector.list()).toHaveLength(0);
  });

  it('raises a note for a kept directory the generator changed', async () => {
    git(repositoryPath, ['checkout', '--quiet', '-b', 'scratch']);
    commitFiles(repositoryPath, [['dir/x.txt', 'x\n']], 'add kept');
    git(repositoryPath, ['branch', '--force', 'generated', 'scratch']);
    git(repositoryPath, ['checkout', '--quiet', 'main']);
    const tree = writeTree('out', [['dir/x.txt', 'changed\n']]);

    await service.commit(requestFor(tree, { keepFiles: ['dir'] }), collector);

    expect(collector.list().map((d) => d.code)).toEqual(['Repo/KeepFileKept']);
    expect(readBlob('generated:dir/x.txt')).toBe('x\n');
  });

  it.each([
    '../outside',
    '/abs',
    '\\\\server\\share\\x',
    'C:\\x',
    'C:x',
    'a\\..\\..\\x',
    '.git/config',
    '.GIT/config',
    '.Git',
    '.',
  ])('rejects the keep_files path %s, committing nothing', async (keepFile) => {
    const tree = writeTree('out', [['src/a.ts', 'a\n']]);
    const tipBefore = git(repositoryPath, ['rev-parse', 'generated']);

    const failure = await service
      .commit(requestFor(tree, { keepFiles: [keepFile] }), collector)
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(KeepFilePathInvalidException);
    expect(git(repositoryPath, ['rev-parse', 'generated'])).toBe(tipBefore);
  });
});
