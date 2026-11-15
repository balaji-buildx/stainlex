import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
} from '@stainlex/diagnostics';
import { goGoldenToolchainVersion } from '@stainlex/writer-kit';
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
import { InheritingProcessRunner, InstalledGoToolchain } from './go-merge.spec-support.js';
import { MergeChainService } from './merge-chain.service.js';

/** The module every spec repository holds, stdlib only, so nothing is fetched. */
const goModule: [string, string] = ['go.mod', 'module example.com/sdk\n\ngo 1.22\n'];

/**
 * A gofmt-canonical Go file holding one function per name, each returning its own name.
 *
 * @param packageName - the package clause.
 * @param functions - each function's name, in order.
 * @returns the file's text.
 */
function goFile(packageName: string, ...functions: string[]): string {
  const bodies = functions.map(
    (name) => `// ${name} returns its name.\nfunc ${name}() string {\n\treturn "${name}"\n}\n`,
  );
  return [`package ${packageName}\n`, ...bodies].join('\n');
}

/** The generated TypeScript file on the queue's base. */
const baseClient = "export class Client {\n  get(): string {\n    return 'v1';\n  }\n}\n";

/**
 * Adds methods at the end of the base TypeScript class, where git sees both sides insert at one
 * place and conflicts.
 *
 * @param methods - each method's name.
 * @returns the client file.
 */
function addMethods(...methods: string[]): string {
  const added = methods.map((name) => `\n\n  ${name}(): string {\n    return '${name}';\n  }`);
  return baseClient.replace('  }\n}', `  }${added.join('')}\n}`);
}

const goRunner = new InheritingProcessRunner();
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
    resolution: { resolver: resolution.createResolver('go', collector), collector },
  });
}

/**
 * Lists the packages each `go vet` the Go merge ran was given.
 *
 * @returns each run's package arguments.
 */
function listVettedPackages(): string[][] {
  return goRunner.requests
    .filter(({ args }) => args[0] === 'vet')
    .map(({ args }) => args.filter((argument) => argument.startsWith('./')));
}

describe('ConflictResolutionService: the Go merge in the cherry-pick', () => {
  beforeEach(() => {
    scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-conflict-resolution-go-spec-'));
    repositoryPath = createRepository(scratchDirectory, 'sdk', 'main', [
      goModule,
      ['client/a.go', goFile('client', 'GetA')],
      ['client/b.go', goFile('client', 'GetB')],
      ['widget/widget.go', goFile('widget', 'Get')],
      ['src/client.ts', baseClient],
    ]);
    git(repositoryPath, ['branch', 'generated']);
    git(repositoryPath, ['branch', 'next']);
    collector = new DiagnosticCollector(diagnosticCatalogue);
    service = new MergeChainService(
      new GitRepositoryService(new RecordingProcessRunner(), gitExecutable),
    );
    goRunner.requests.length = 0;
    goRunner.reportedGoVersion = null;
    resolution = new ConflictResolutionService(
      mergeGrammarSources,
      new InstalledGoToolchain(),
      goRunner,
    );
  });

  afterEach(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('lands a pick with two conflicted Go files of one package, vetting the package once', async () => {
    commitOn('next', [
      ['client/a.go', goFile('client', 'GetA', 'CustomA')],
      ['client/b.go', goFile('client', 'GetB', 'CustomB')],
    ]);
    const conflicting = commitOn('generated', [
      ['client/a.go', goFile('client', 'GetA', 'ListA')],
      ['client/b.go', goFile('client', 'GetB', 'ListB')],
    ]);

    const outcome = await pickWithAstMerge();

    expect(outcome).toMatchObject({
      landed: [conflicting],
      conflict: null,
      resolvedPaths: ['client/a.go', 'client/b.go'],
    });
    expect(readBlob('next:client/a.go')).toBe(goFile('client', 'GetA', 'ListA', 'CustomA'));
    expect(readBlob('next:client/b.go')).toBe(goFile('client', 'GetB', 'ListB', 'CustomB'));
    expect(listVettedPackages()).toEqual([['./client']]);
    expect(collector.list().map(({ code, target }) => `${code} ${target}`)).toEqual([
      'Repo/SemanticMergeApplied go',
      'Repo/SemanticMergeApplied go',
    ]);
  });

  it('makes one Go merge per package when a pick conflicts in two packages', async () => {
    commitOn('next', [
      ['client/a.go', goFile('client', 'GetA', 'CustomA')],
      ['widget/widget.go', goFile('widget', 'Get', 'Custom')],
    ]);
    commitOn('generated', [
      ['client/a.go', goFile('client', 'GetA', 'ListA')],
      ['widget/widget.go', goFile('widget', 'Get', 'List')],
    ]);

    const outcome = await pickWithAstMerge();

    expect(outcome.resolvedPaths).toEqual(['client/a.go', 'widget/widget.go']);
    expect(listVettedPackages()).toEqual([['./client'], ['./widget']]);
  });

  it('lands a pick that conflicts in a TypeScript file and a Go file together', async () => {
    commitOn('next', [
      ['src/client.ts', addMethods('custom')],
      ['client/a.go', goFile('client', 'GetA', 'CustomA')],
    ]);
    const conflicting = commitOn('generated', [
      ['src/client.ts', addMethods('list')],
      ['client/a.go', goFile('client', 'GetA', 'ListA')],
    ]);

    const outcome = await pickWithAstMerge();

    expect(outcome).toMatchObject({
      landed: [conflicting],
      resolvedPaths: ['client/a.go', 'src/client.ts'],
    });
    expect(readBlob('next:src/client.ts')).toBe(addMethods('list', 'custom'));
    expect(readBlob('next:client/a.go')).toBe(goFile('client', 'GetA', 'ListA', 'CustomA'));
    expect(collector.list().map(({ code }) => code)).toEqual([
      'Repo/SemanticMergeApplied',
      'Repo/SemanticMergeApplied',
    ]);
  });

  it('sends the whole pick to review when a Go file fails vet, the TypeScript file it settled included', async () => {
    // The custom code calls GetB, whose result the generated commit changes to an int in b.go,
    // which git merges cleanly: a.go merges declaration by declaration, but no longer compiles.
    const customCaller = `${goFile('client', 'GetA')}\n// CustomA shouts GetB.\nfunc CustomA() string {\n\treturn GetB() + "!"\n}\n`;
    const nextTip = commitOn('next', [
      ['src/client.ts', addMethods('custom')],
      ['client/a.go', customCaller],
    ]);
    commitOn('generated', [
      ['src/client.ts', addMethods('list')],
      ['client/a.go', goFile('client', 'GetA', 'ListA')],
      [
        'client/b.go',
        'package client\n\n// GetB returns a count.\nfunc GetB() int {\n\treturn 1\n}\n',
      ],
    ]);

    const outcome = await pickWithAstMerge();

    expect(outcome.conflict?.conflictingPaths).toEqual(['client/a.go', 'src/client.ts']);
    expect(outcome.resolvedPaths).toEqual([]);
    expect(listVettedPackages()).toEqual([['./client']]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(readBlob('next:client/a.go')).toBe(customCaller);
    expect(readBlob('next:src/client.ts')).toBe(addMethods('custom'));
    expect(collector.list()).toEqual([]);
  });

  it('raises Toolchain/VersionMismatch and sends the pick to review when another Go is installed', async () => {
    goRunner.reportedGoVersion = 'go1.26.0';
    const nextTip = commitOn('next', [['client/a.go', goFile('client', 'GetA', 'CustomA')]]);
    commitOn('generated', [['client/a.go', goFile('client', 'GetA', 'ListA')]]);

    const outcome = await pickWithAstMerge();

    expect(outcome.conflict?.conflictingPaths).toEqual(['client/a.go']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(readBlob('next:client/a.go')).toBe(goFile('client', 'GetA', 'CustomA'));
    expect(listVettedPackages()).toEqual([]);
    const [warning, ...others] = collector.list();
    expect(others).toEqual([]);
    expect(warning).toMatchObject({
      code: 'Toolchain/VersionMismatch',
      severity: DiagnosticSeverity.warning,
      target: 'go',
    });
    expect(warning?.message).toContain(goGoldenToolchainVersion);
    expect(warning?.message).toContain('go1.26.0');
  });
});
