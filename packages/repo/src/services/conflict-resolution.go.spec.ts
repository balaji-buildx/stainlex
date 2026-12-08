import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
} from '@stainlex/diagnostics';
import { goGoldenToolchainVersion, type IToolchain } from '@stainlex/writer-kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { mergeGrammarSources } from '../constants/merge-grammar-sources.constant.js';
import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import type { IQueuePickOutcome } from '../interfaces/i-queue-pick-outcome.js';
import { ConflictResolutionService } from './conflict-resolution.service.js';
import {
  commitFiles,
  createRepository,
  FailingCommitRunner,
  git,
  gitExecutable,
  readBlob,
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
 * Picks the queued generated commits with the AST merge as the resolver.
 *
 * @returns the queue's outcome.
 */
function pickWithAstMerge(): Promise<IQueuePickOutcome> {
  return service.pickQueue(repositoryPath, 'next', 'generated', {
    onPicked: null,
    resolution: { resolver: resolution.createResolver('go', collector), collector },
    vetting: null,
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
    expect(readBlob(repositoryPath, 'next:client/a.go')).toBe(
      goFile('client', 'GetA', 'ListA', 'CustomA'),
    );
    expect(readBlob(repositoryPath, 'next:client/b.go')).toBe(
      goFile('client', 'GetB', 'ListB', 'CustomB'),
    );
    expect(listVettedPackages()).toEqual([['./client']]);
    expect(collector.list().map(({ code, target }) => `${code} ${target}`)).toEqual([
      'Repo/SemanticMergeApplied go',
      'Repo/SemanticMergeApplied go',
    ]);
  });

  it('records no note and leaves next where it was when a Go pick fails after settling', async () => {
    const nextTip = commitOn('next', [
      ['client/a.go', goFile('client', 'GetA', 'CustomA')],
      ['client/b.go', goFile('client', 'GetB', 'CustomB')],
    ]);
    commitOn('generated', [
      ['client/a.go', goFile('client', 'GetA', 'ListA')],
      ['client/b.go', goFile('client', 'GetB', 'ListB')],
    ]);
    service = new MergeChainService(
      new GitRepositoryService(new FailingCommitRunner(), gitExecutable),
    );

    await expect(pickWithAstMerge()).rejects.toThrow(GitCommandFailedException);

    expect(listVettedPackages()).toEqual([['./client']]);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(collector.list()).toEqual([]);
  });

  it('sends a pick to review unchanged, with no note, when the Go merge leaves a file in conflict', async () => {
    const custom = goFile('client', 'GetA').replace('return "GetA"', 'return "mine"');
    const nextTip = commitOn('next', [['client/a.go', custom]]);
    commitOn('generated', [
      ['client/a.go', goFile('client', 'GetA').replace('return "GetA"', 'return "v2"')],
    ]);

    const outcome = await pickWithAstMerge();

    expect(outcome.conflict?.conflictingPaths).toEqual(['client/a.go']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(readBlob(repositoryPath, 'next:client/a.go')).toBe(custom);
    expect(collector.list()).toEqual([]);
  });

  it('settles a pick whose conflicts span a package and the package it imports, in one Go merge', async () => {
    // client/uses.go imports widget; the generated side calls widget.List, which it adds to the
    // conflicted widget.go, so client builds only with widget's merged text beside it.
    const uses = (...calls: string[]): [string, string] => {
      const bodies = calls.map(
        (name) =>
          `// Use${name} calls widget.${name}.\nfunc Use${name}() string {\n\treturn widget.${name}()\n}\n`,
      );
      const header = 'package client\n\nimport "example.com/sdk/widget"\n';
      return ['client/uses.go', [header, ...bodies].join('\n')];
    };
    git(repositoryPath, ['checkout', '--quiet', 'main']);
    commitFiles(repositoryPath, [uses('Get')], 'uses');
    git(repositoryPath, ['branch', '--force', 'generated', 'main']);
    git(repositoryPath, ['branch', '--force', 'next', 'main']);
    commitOn('next', [
      uses('Get', 'Custom'),
      ['widget/widget.go', goFile('widget', 'Get', 'Custom')],
    ]);
    const conflicting = commitOn('generated', [
      uses('Get', 'List'),
      ['widget/widget.go', goFile('widget', 'Get', 'List')],
    ]);

    const outcome = await pickWithAstMerge();

    expect(outcome).toMatchObject({
      landed: [conflicting],
      resolvedPaths: ['client/uses.go', 'widget/widget.go'],
    });
    expect(readBlob(repositoryPath, 'next:client/uses.go')).toBe(uses('Get', 'List', 'Custom')[1]);
    expect(readBlob(repositoryPath, 'next:widget/widget.go')).toBe(
      goFile('widget', 'Get', 'List', 'Custom'),
    );
    expect(listVettedPackages()).toEqual([['./client', './widget']]);
  });

  it('sends a conflicted .go file to review unchanged when the SDK is not a Go target, running no Go', async () => {
    const nextTip = commitOn('next', [['client/a.go', goFile('client', 'GetA', 'CustomA')]]);
    commitOn('generated', [['client/a.go', goFile('client', 'GetA', 'ListA')]]);

    const outcome = await service.pickQueue(repositoryPath, 'next', 'generated', {
      onPicked: null,
      resolution: { resolver: resolution.createResolver('typescript', collector), collector },
      vetting: null,
    });

    expect(outcome.conflict?.conflictingPaths).toEqual(['client/a.go']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(readBlob(repositoryPath, 'next:client/a.go')).toBe(goFile('client', 'GetA', 'CustomA'));
    expect(goRunner.requests).toEqual([]);
    expect(collector.list()).toEqual([]);
  });

  it('lets a missing Go toolchain throw for a Go target (D103), leaving next where it was', async () => {
    const missing = new Error('go was not found');
    const missingToolchain: IToolchain = {
      resolve: () => {
        throw missing;
      },
    };
    resolution = new ConflictResolutionService(mergeGrammarSources, missingToolchain, goRunner);
    const nextTip = commitOn('next', [['client/a.go', goFile('client', 'GetA', 'CustomA')]]);
    commitOn('generated', [['client/a.go', goFile('client', 'GetA', 'ListA')]]);

    await expect(pickWithAstMerge()).rejects.toBe(missing);

    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(collector.list()).toEqual([]);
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
    expect(readBlob(repositoryPath, 'next:src/client.ts')).toBe(addMethods('list', 'custom'));
    expect(readBlob(repositoryPath, 'next:client/a.go')).toBe(
      goFile('client', 'GetA', 'ListA', 'CustomA'),
    );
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
    expect(readBlob(repositoryPath, 'next:client/a.go')).toBe(customCaller);
    expect(readBlob(repositoryPath, 'next:src/client.ts')).toBe(addMethods('custom'));
    expect(collector.list()).toEqual([]);
  });

  it('raises Toolchain/VersionMismatch and sends the pick to review when another Go is installed', async () => {
    goRunner.reportedGoVersion = 'go1.26.0';
    const nextTip = commitOn('next', [['client/a.go', goFile('client', 'GetA', 'CustomA')]]);
    commitOn('generated', [['client/a.go', goFile('client', 'GetA', 'ListA')]]);

    const outcome = await pickWithAstMerge();

    expect(outcome.conflict?.conflictingPaths).toEqual(['client/a.go']);
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextTip);
    expect(readBlob(repositoryPath, 'next:client/a.go')).toBe(goFile('client', 'GetA', 'CustomA'));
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
