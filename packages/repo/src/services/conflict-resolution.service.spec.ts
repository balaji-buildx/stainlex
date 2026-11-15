import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { mergeGrammarSources } from '../constants/merge-grammar-sources.constant.js';
import type { IQueuePickOutcome } from '../interfaces/i-queue-pick-outcome.js';
import { ConflictResolutionService } from './conflict-resolution.service.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { GitRepositoryService } from './git-repository.service.js';
import { MergeChainService } from './merge-chain.service.js';

/** The generated file on the queue's base: one generated class. */
const baseClient = [
  "import { a } from './a';",
  '',
  '/** The client 🚀. */',
  'export class Client {',
  '  get(): string {',
  "    return 'v1';",
  '  }',
  '}',
  '',
].join('\n');

/** A custom method added at the end of the class, on the integrated branch. */
const customMethod = "\n\n  custom(): string {\n    return 'mine';\n  }";

/** A generated method added at the end of the class, on the new generated commit. */
const generatedMethod = '\n\n  list(): string[] {\n    return [];\n  }';

let scratchDirectory: string;
let repositoryPath: string;
let collector: DiagnosticCollector;
let service: MergeChainService;
let resolution: ConflictResolutionService;

/**
 * Commits files on a branch, then returns to `main`.
 *
 * @param branch - the branch that receives the commit.
 * @param files - each file's path and content.
 * @returns the new commit.
 */
function commitOn(branch: string, files: ReadonlyArray<[string, string]>): string {
  git(repositoryPath, ['checkout', '--quiet', branch]);
  commitFiles(repositoryPath, files, `change ${branch}`);
  const commit = git(repositoryPath, ['rev-parse', 'HEAD']);
  git(repositoryPath, ['checkout', '--quiet', 'main']);
  return commit;
}

/**
 * Adds methods at the end of the base client's class, where git sees both sides insert at one
 * place and conflicts.
 *
 * @param methods - each method's text, with the blank line before it.
 * @returns the client file.
 */
function addMethods(...methods: string[]): string {
  return baseClient.replace('  }\n}', `  }${methods.join('')}\n}`);
}

/**
 * Reads a blob untrimmed.
 *
 * @param revisionPath - `<revision>:<path>`.
 * @returns its content.
 */
function readBlob(revisionPath: string): string {
  return spawnSync(gitExecutable, ['show', revisionPath], {
    cwd: repositoryPath,
    encoding: 'utf8',
  }).stdout;
}

/**
 * Picks the queued generated commits with the AST merge as the resolver.
 *
 * @returns the queue's outcome.
 */
function pickWithAstMerge(): Promise<IQueuePickOutcome> {
  return service.pickQueue(repositoryPath, 'next', 'generated', {
    onPicked: null,
    resolver: resolution.createResolver('typescript', collector),
  });
}

describe('ConflictResolutionService: the AST merge in the cherry-pick', () => {
  beforeEach(() => {
    scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-conflict-resolution-spec-'));
    repositoryPath = createRepository(scratchDirectory, 'sdk', 'main', [
      ['src/client.ts', baseClient],
      ['README.md', 'v1\n'],
    ]);
    git(repositoryPath, ['branch', 'generated']);
    git(repositoryPath, ['branch', 'next']);
    collector = new DiagnosticCollector(diagnosticCatalogue);
    service = new MergeChainService(
      new GitRepositoryService(new RecordingProcessRunner(), gitExecutable),
    );
    resolution = new ConflictResolutionService(mergeGrammarSources);
  });

  afterEach(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('lands a pick whose conflicting file the AST merge settles, and names the path it settled', async () => {
    commitOn('next', [['src/client.ts', addMethods(customMethod)]]);
    const conflicting = commitOn('generated', [['src/client.ts', addMethods(generatedMethod)]]);

    const outcome = await pickWithAstMerge();

    expect(outcome).toMatchObject({
      landed: [conflicting],
      conflict: null,
      resolvedPaths: ['src/client.ts'],
    });
    expect(readBlob('next:src/client.ts')).toBe(addMethods(generatedMethod, customMethod));
    expect(git(repositoryPath, ['log', '-1', '--format=%(trailers:only)', 'next'])).toBe(
      `Stainlex-Generated-Commit: ${conflicting}`,
    );
    expect(collector.list().map(({ code, target }) => `${code} ${target}`)).toEqual([
      'Repo/SemanticMergeApplied typescript',
    ]);
  });

  it('sends the whole pick to review when another conflicting file has no grammar, raising nothing', async () => {
    const nextTip = commitOn('next', [
      ['src/client.ts', addMethods(customMethod)],
      ['README.md', 'custom\n'],
    ]);
    commitOn('generated', [
      ['src/client.ts', addMethods(generatedMethod)],
      ['README.md', 'v2\n'],
    ]);

    const outcome = await pickWithAstMerge();

    expect(outcome.conflict?.conflictingPaths).toEqual(['README.md', 'src/client.ts']);
    expect(outcome.resolvedPaths).toEqual([]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(collector.list()).toEqual([]);
  });

  it('sends a pick to review when the AST merge leaves its file in conflict', async () => {
    const nextTip = commitOn('next', [['src/client.ts', baseClient.replace("'v1'", "'mine'")]]);
    commitOn('generated', [['src/client.ts', baseClient.replace("'v1'", "'v2'")]]);

    const outcome = await pickWithAstMerge();

    expect(outcome.conflict?.conflictingPaths).toEqual(['src/client.ts']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(collector.list()).toEqual([]);
  });

  it('sends a pick with an unmerged Go file to review unchanged, until the Go batch merge is wired', async () => {
    const goBase = 'package client\n\nfunc Get() string {\n\treturn "v1"\n}\n';
    const goFile = (tail: string): [string, string] => ['client/client.go', `${goBase}${tail}`];
    git(repositoryPath, ['checkout', '--quiet', 'main']);
    commitFiles(repositoryPath, [goFile('')], 'go file');
    git(repositoryPath, ['branch', '--force', 'generated', 'main']);
    git(repositoryPath, ['branch', '--force', 'next', 'main']);
    const nextTip = commitOn('next', [goFile('\nfunc Custom() {}\n')]);
    commitOn('generated', [goFile('\nfunc List() {}\n')]);

    const outcome = await pickWithAstMerge();

    expect(outcome.conflict?.conflictingPaths).toEqual(['client/client.go']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(readBlob('next:client/client.go')).toBe(goFile('\nfunc Custom() {}\n')[1]);
    expect(collector.list()).toEqual([]);
  });

  it('sends a pick to review when one side deleted the conflicting file', async () => {
    commitOn('next', [['src/client.ts', baseClient.replace("'v1'", "'mine'")]]);
    git(repositoryPath, ['checkout', '--quiet', 'generated']);
    git(repositoryPath, ['rm', '--quiet', 'src/client.ts']);
    git(repositoryPath, ['commit', '--quiet', '-m', 'delete']);
    git(repositoryPath, ['checkout', '--quiet', 'main']);

    const outcome = await pickWithAstMerge();

    expect(outcome.conflict?.conflictingPaths).toEqual(['src/client.ts']);
    expect(collector.list()).toEqual([]);
  });

  it('keeps the executable mode the three versions share', async () => {
    git(repositoryPath, ['update-index', '--chmod=+x', 'src/client.ts']);
    git(repositoryPath, ['commit', '--quiet', '-m', 'executable']);
    git(repositoryPath, ['branch', '--force', 'generated', 'main']);
    git(repositoryPath, ['branch', '--force', 'next', 'main']);
    commitOn('next', [['src/client.ts', addMethods(customMethod)]]);
    commitOn('generated', [['src/client.ts', addMethods(generatedMethod)]]);

    const outcome = await pickWithAstMerge();

    expect(outcome.resolvedPaths).toEqual(['src/client.ts']);
    expect(git(repositoryPath, ['ls-tree', 'next', 'src/client.ts'])).toMatch(/^100755 /u);
  });
});
