import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import type { IChildProcessOutcome, IChildProcessRequest } from '@stainlex/writer-kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';

import { mergeGrammarSources } from '../constants/merge-grammar-sources.constant.js';
import type { IQueuePickOptions } from '../interfaces/i-queue-pick-options.js';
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
import { InheritingProcessRunner, InstalledGoToolchain } from './go-merge.spec-support.js';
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
 * Commits files on `main` and starts `generated` and `next` again from it, as the queue's base.
 *
 * @param files - each file's path and content.
 */
function resetTo(files: ReadonlyArray<[string, string]>): void {
  git(repositoryPath, ['checkout', '--quiet', 'main']);
  commitFiles(repositoryPath, files, 'base');
  git(repositoryPath, ['branch', '--force', 'generated', 'main']);
  git(repositoryPath, ['branch', '--force', 'next', 'main']);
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
 * @param chain - the merge chain to pick with.
 * @param onPicked - called with each landed pick, or `null`.
 * @returns the queue's outcome.
 */
function pickWithAstMerge(
  chain = service,
  onPicked: IQueuePickOptions['onPicked'] = null,
): Promise<IQueuePickOutcome> {
  return chain.pickQueue(repositoryPath, 'next', 'generated', {
    onPicked,
    resolution: { resolver: resolution.createResolver('typescript', collector), collector },
  });
}

/** Runs git as the recording runner does, but fails the commit that lands a pick. */
class FailingCommitRunner extends RecordingProcessRunner {
  override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    if (request.args.includes('commit') && request.args.includes('-C')) {
      return super.run({ ...request, args: [...request.args, '--no-such-option'] });
    }
    return super.run(request);
  }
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
    resolution = new ConflictResolutionService(
      mergeGrammarSources,
      new InstalledGoToolchain(),
      new InheritingProcessRunner(),
    );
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

  it('records no note and leaves next where it was when the pick fails after settling', async () => {
    const nextTip = commitOn('next', [['src/client.ts', addMethods(customMethod)]]);
    commitOn('generated', [['src/client.ts', addMethods(generatedMethod)]]);
    const failing = new MergeChainService(
      new GitRepositoryService(new FailingCommitRunner(), gitExecutable),
    );

    await expect(pickWithAstMerge(failing)).rejects.toThrow(GitCommandFailedException);

    expect(collector.list()).toEqual([]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
  });

  it("records a landed pick's notes before the onPicked hook, so a hook that fails keeps them", async () => {
    commitOn('next', [['src/client.ts', addMethods(customMethod)]]);
    commitOn('generated', [['src/client.ts', addMethods(generatedMethod)]]);
    const hookFailure = new Error('the hook failed');

    await expect(pickWithAstMerge(service, () => Promise.reject(hookFailure))).rejects.toBe(
      hookFailure,
    );

    expect(readBlob('next:src/client.ts')).toBe(addMethods(generatedMethod, customMethod));
    expect(collector.list().map(({ code }) => code)).toEqual(['Repo/SemanticMergeApplied']);
  });

  it('settles one pick and sends a later one to review, keeping the first pick and its path', async () => {
    commitOn('next', [['src/client.ts', addMethods(customMethod)]]);
    const settled = commitOn('generated', [['src/client.ts', addMethods(generatedMethod)]]);
    commitOn('next', [['README.md', 'custom\n']]);
    const conflicting = commitOn('generated', [['README.md', 'v2\n']]);

    const outcome = await pickWithAstMerge();

    expect(outcome).toMatchObject({
      landed: [settled],
      newGenerated: settled,
      resolvedPaths: ['src/client.ts'],
      conflict: { conflictingCommit: conflicting, conflictingPaths: ['README.md'] },
    });
    expect(readBlob('next:src/client.ts')).toBe(addMethods(generatedMethod, customMethod));
    expect(collector.list().map(({ code }) => code)).toEqual(['Repo/SemanticMergeApplied']);
  });

  it('keeps a byte order mark at the start of a settled file', async () => {
    const withBom = (text: string): string => `\uFEFF${text}`;
    resetTo([['src/client.ts', withBom(baseClient)]]);
    commitOn('next', [['src/client.ts', withBom(addMethods(customMethod))]]);
    commitOn('generated', [['src/client.ts', withBom(addMethods(generatedMethod))]]);

    const outcome = await pickWithAstMerge();

    expect(outcome.resolvedPaths).toEqual(['src/client.ts']);
    expect(readBlob('next:src/client.ts')).toBe(withBom(addMethods(generatedMethod, customMethod)));
  });

  it('keeps CRLF line endings in a settled file, staging it unfiltered', async () => {
    const crlf = (text: string): string => text.replaceAll('\n', '\r\n');
    resetTo([['src/client.ts', crlf(baseClient)]]);
    commitOn('next', [['src/client.ts', crlf(addMethods(customMethod))]]);
    commitOn('generated', [['src/client.ts', crlf(addMethods(generatedMethod))]]);

    const outcome = await pickWithAstMerge();

    expect(outcome.resolvedPaths).toEqual(['src/client.ts']);
    expect(readBlob('next:src/client.ts')).toBe(crlf(addMethods(generatedMethod, customMethod)));
  });

  it('sends a pick to review when a version holds U+FFFD, which may stand for bytes that are not UTF-8', async () => {
    const replaced = baseClient.replace("'v1'", "'v1 \uFFFD'");
    resetTo([['src/client.ts', replaced]]);
    const nextTip = commitOn('next', [
      ['src/client.ts', replaced.replace('  }\n}', `  }${customMethod}\n}`)],
    ]);
    commitOn('generated', [
      ['src/client.ts', replaced.replace('  }\n}', `  }${generatedMethod}\n}`)],
    ]);

    const outcome = await pickWithAstMerge();

    expect(outcome.conflict?.conflictingPaths).toEqual(['src/client.ts']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(collector.list()).toEqual([]);
  });

  it('sends a conflicting .tsx file to review unchanged, since no grammar covers JSX', async () => {
    resetTo([['src/view.tsx', baseClient]]);
    const nextTip = commitOn('next', [['src/view.tsx', addMethods(customMethod)]]);
    commitOn('generated', [['src/view.tsx', addMethods(generatedMethod)]]);

    const outcome = await pickWithAstMerge();

    expect(outcome.conflict?.conflictingPaths).toEqual(['src/view.tsx']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(readBlob('next:src/view.tsx')).toBe(addMethods(customMethod));
    expect(collector.list()).toEqual([]);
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

  it('sends a pick with an unmerged Go file to review unchanged when the Go merge leaves it in conflict', async () => {
    const goFile = (body: string): [string, string] => [
      'client/client.go',
      `package client

func Get() string {
	return "${body}"
}
`,
    ];
    resetTo([goFile('v1')]);
    const nextTip = commitOn('next', [goFile('mine')]);
    commitOn('generated', [goFile('v2')]);

    const outcome = await service.pickQueue(repositoryPath, 'next', 'generated', {
      onPicked: null,
      resolution: { resolver: resolution.createResolver('go', collector), collector },
    });

    expect(outcome.conflict?.conflictingPaths).toEqual(['client/client.go']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(readBlob('next:client/client.go')).toBe(goFile('mine')[1]);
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
