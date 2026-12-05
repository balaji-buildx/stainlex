import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { IIntegratedTreeCheckOutcome } from '../interfaces/i-integrated-tree-check-outcome.js';
import type { IIntegratedTreeCheckRequest } from '../interfaces/i-integrated-tree-check-request.js';
import type { IQueuePickOutcome } from '../interfaces/i-queue-pick-outcome.js';
import type { IIntegratedTreeCheck } from '../ports/integrated-tree-check.port.js';
import {
  commitFiles,
  createRepository,
  git,
  gitExecutable,
  RecordingProcessRunner,
} from './git-fixture.spec-support.js';
import { GitRepositoryService } from './git-repository.service.js';
import { MergeChainService } from './merge-chain.service.js';

/** The custom file the scripted check reads, which imports `listAccounts` from the client. */
const customPath = 'src/lib/report.ts';

/** A custom file that never compiles: once on `next`, the integrated branch already fails. */
const brokenPath = 'src/lib/broken.ts';

/** The generated client. */
const clientPath = 'src/client.ts';

/** A custom file that imports a package the machine may lack: flagged whenever the environment is broken. */
const helpersPath = 'src/lib/helpers.ts';

/** What a machine that lacks the `ws` package prints for a custom file that imports it (TS2307). */
const missingModuleError = `${helpersPath}: error TS2307: Cannot find module 'ws'`;

/** Git's empty tree, which every repository holds. */
const emptyTree = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/**
 * A type check that flags the custom report when the client no longer exports `listAccounts`, a
 * broken custom file whenever it is present, and the client and the custom helpers in every tree
 * when the machine lacks what the check needs; recording each tree it saw.
 */
class ScriptedTreeCheck implements IIntegratedTreeCheck {
  /** Each tree checked, by directory. */
  readonly checkedTrees: string[] = [];

  /** Whether the machine lacks the SDK's dependencies, so the client fails in every tree. */
  isEnvironmentBroken = false;

  /** Whether the machine lacks a package a custom file imports: an unresolved-module error. */
  isModuleMissing = false;

  /** {@inheritDoc IIntegratedTreeCheck.check} */
  check(request: IIntegratedTreeCheckRequest): Promise<IIntegratedTreeCheckOutcome> {
    const { treeDirectory } = request;
    this.checkedTrees.push(treeDirectory);
    const has = (path: string): boolean => existsSync(join(treeDirectory, path));
    const client = readFileSync(join(treeDirectory, clientPath), 'utf8');
    const missesModule = this.isModuleMissing && has(helpersPath);
    const flaggedPaths = [
      ...(missesModule ? [helpersPath] : []),
      ...(client.includes('BROKEN') ? [clientPath] : []),
      ...(this.isEnvironmentBroken ? [clientPath] : []),
      ...(this.isEnvironmentBroken && has(helpersPath) ? [helpersPath] : []),
      ...(has(brokenPath) ? [brokenPath] : []),
      ...(has(customPath) && !client.includes('listAccounts') ? [customPath] : []),
    ].sort();
    const errors = flaggedPaths
      .filter((path) => !missesModule || path !== helpersPath)
      .map((path) => `${path}: error TS2724`);
    return Promise.resolve({
      isPassed: flaggedPaths.length === 0,
      command: 'tsc --noEmit -p tsconfig.json',
      outputExcerpt: flaggedPaths.map((path) => `${path}(1,1): error TS2724`).join('\n'),
      flaggedPaths,
      errors: [...new Set(errors)],
      unresolvedModuleErrors: missesModule ? [missingModuleError] : [],
    });
  }
}

let scratchDirectory: string;
let repositoryPath: string;
let service: MergeChainService;
let check: ScriptedTreeCheck;
let collector: DiagnosticCollector;

/**
 * Commits files on a branch, then returns to `main`.
 *
 * @param branch - the branch.
 * @param files - each file's path and content.
 * @param message - the commit message.
 * @returns the new commit.
 */
function commitOn(branch: string, files: ReadonlyArray<[string, string]>, message: string): string {
  git(repositoryPath, ['checkout', '--quiet', branch]);
  const commit = commitFiles(repositoryPath, files, message);
  git(repositoryPath, ['checkout', '--quiet', 'main']);
  return commit;
}

/**
 * Commits a generated client on `generated`.
 *
 * @param exported - the function the client exports.
 * @param body - its body, so two builds differ.
 * @returns the generated commit.
 */
function generate(exported: string, body: string): string {
  const client = `export function ${exported}(): string[] {\n  return [${body}];\n}\n`;
  return commitOn('generated', [[clientPath, client]], 'chore: update generated SDK');
}

/**
 * Cherry-picks the queue with the scripted check vetting each pick.
 *
 * @returns how the queue ended.
 */
function pickVetted(): Promise<IQueuePickOutcome> {
  return service.pickQueue(repositoryPath, 'next', 'generated', {
    onPicked: null,
    resolution: null,
    vetting: {
      check,
      target: 'typescript',
      collector,
      log: {
        alreadyFailingCommits: [],
        inconclusiveCommits: [],
        environmentErrors: new Set(),
        command: '',
      },
      isOpeningReview: true,
    },
  });
}

/**
 * Lists the codes and severities raised.
 *
 * @returns each diagnostic's code and severity.
 */
function listRaised(): string[][] {
  return collector.list().map(({ code, severity }) => [code, severity]);
}

describe('MergeChainService post-merge vetting (task 570-V)', () => {
  beforeEach(() => {
    scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-merge-vet-spec-'));
    repositoryPath = createRepository(scratchDirectory, 'sdk', 'main', [
      [clientPath, 'export function listAccounts(): string[] {\n  return [];\n}\n'],
    ]);
    const root = git(repositoryPath, ['rev-parse', 'HEAD']);
    git(repositoryPath, ['branch', 'generated']);
    git(repositoryPath, ['branch', 'next']);
    commitOn(
      'next',
      [[customPath, "import { listAccounts } from '../client';\n"]],
      `custom report\n\nStainlex-Generated-Commit: ${root}`,
    );
    service = new MergeChainService(
      new GitRepositoryService(new RecordingProcessRunner(), gitExecutable),
    );
    check = new ScriptedTreeCheck();
    collector = new DiagnosticCollector(diagnosticCatalogue);
  });

  afterEach(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('lands a pick whose merged tree passes the check, having checked that tree once', async () => {
    generate('listAccounts', '""');

    const outcome = await pickVetted();

    expect(outcome.conflict).toBeNull();
    expect(outcome.landed).toHaveLength(1);
    expect(check.checkedTrees).toHaveLength(1);
    expect(check.checkedTrees.every((tree) => !existsSync(tree))).toBe(true);
    expect(collector.list()).toEqual([]);
  });

  it('sends a clean merge that breaks custom code to a marked review naming the flagged file', async () => {
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);
    const renaming = generate('listAllAccounts', '');

    const outcome = await pickVetted();

    expect(outcome.landed).toEqual([]);
    expect(outcome.conflict).toEqual({
      previousGenerated: outcome.base,
      conflictingCommit: renaming,
      conflictingPaths: [customPath],
      isMergeVetFailure: true,
    });
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
    expect(check.checkedTrees).toHaveLength(3);
    expect(check.checkedTrees.every((tree) => !existsSync(tree))).toBe(true);
    expect(listRaised()).toEqual([['Repo/MergeVetFailed', 'warning']]);
    const [diagnostic] = collector.list();
    expect(diagnostic?.message).toContain(renaming);
    expect(diagnostic?.message).toContain(`tsc --noEmit -p tsconfig.json) in ${customPath}`);
    expect(diagnostic?.message).toContain('merges cleanly');
  });

  it('lands picks onto a branch that already fails, with one Warning for the whole run', async () => {
    commitOn('next', [[brokenPath, 'export const broken: number = "";\n']], 'broken custom code');
    const first = generate('listAccounts', '"a"');
    const second = generate('listAccounts', '"b"');

    const outcome = await pickVetted();

    expect(outcome).toMatchObject({ conflict: null, landed: [first, second] });
    expect(listRaised()).toEqual([['Repo/MergeVetAlreadyFailing', 'warning']]);
    expect(collector.list()[0]?.message).toContain(`${first}, ${second}`);
  });

  it('skips the parent check on a first pick onto an empty tree, never calling it already failing', async () => {
    const emptyRoot = git(repositoryPath, ['commit-tree', emptyTree, '-m', 'empty first commit']);
    git(repositoryPath, ['branch', '--force', 'generated', emptyRoot]);
    git(repositoryPath, ['branch', '--force', 'next', emptyRoot]);
    check.isEnvironmentBroken = true;
    const first = generate('listAccounts', '');

    const outcome = await pickVetted();

    expect(outcome).toMatchObject({ conflict: null, landed: [first] });
    expect(check.checkedTrees).toHaveLength(2);
    expect(listRaised()).toEqual([['Repo/MergeVetInconclusive', 'warning']]);
  });

  it('checks a full SDK parent with no generated trailer, landing an environment failure as already failing', async () => {
    git(repositoryPath, ['branch', '--force', 'next', 'main']);
    commitOn('next', [[helpersPath, "import httpx from 'httpx';\n"]], 'custom helpers');
    check.isEnvironmentBroken = true;
    const pick = generate('listAccounts', '"a"');

    const outcome = await pickVetted();

    expect(outcome).toMatchObject({ conflict: null, landed: [pick] });
    expect(check.checkedTrees).toHaveLength(2);
    expect(listRaised()).toEqual([['Repo/MergeVetAlreadyFailing', 'warning']]);
  });

  it('fails a merge that adds an error in a generated file though its parent has unresolved-module errors (G2)', async () => {
    commitOn('next', [[helpersPath, "import ws from 'ws';\n"]], 'custom helpers');
    check.isModuleMissing = true;
    const breaking = generate('listAccounts', 'BROKEN');

    const outcome = await pickVetted();

    expect(outcome.landed).toEqual([]);
    expect(outcome.conflict).toMatchObject({
      conflictingCommit: breaking,
      isMergeVetFailure: true,
    });
    expect(listRaised()).toEqual([
      ['Repo/MergeVetFailed', 'warning'],
      ['Repo/MergeVetEnvironment', 'note'],
    ]);
  });

  it('lands a merge that only carries its parent errors, noting the unresolved modules once (G2)', async () => {
    commitOn('next', [[helpersPath, "import ws from 'ws';\n"]], 'custom helpers');
    check.isModuleMissing = true;
    const first = generate('listAccounts', '"a"');
    const second = generate('listAccounts', '"b"');

    const outcome = await pickVetted();

    expect(outcome).toMatchObject({ conflict: null, landed: [first, second] });
    expect(listRaised()).toEqual([
      ['Repo/MergeVetAlreadyFailing', 'warning'],
      ['Repo/MergeVetEnvironment', 'note'],
    ]);
    const note = collector.list()[1];
    expect(note?.message).toContain(missingModuleError);
    expect(note?.message.split(missingModuleError)).toHaveLength(2);
  });

  it('lands a pick whose errors stay in generated files that fail alone too, raising Inconclusive', async () => {
    const pick = generate('listAccounts', '"a"');

    const outcome = await service.pickQueue(repositoryPath, 'next', 'generated', {
      onPicked: null,
      resolution: null,
      vetting: {
        check: new ScriptedGeneratorCheck(check),
        target: 'typescript',
        collector,
        log: {
          alreadyFailingCommits: [],
          inconclusiveCommits: [],
          environmentErrors: new Set(),
          command: '',
        },
        isOpeningReview: true,
      },
    });

    expect(outcome).toMatchObject({ conflict: null, landed: [pick] });
    expect(listRaised()).toEqual([['Repo/MergeVetInconclusive', 'warning']]);
    expect(collector.list()[0]?.message).toContain(pick);
  });

  it('still reviews a new error in custom code when the machine fails every tree', async () => {
    check.isEnvironmentBroken = true;
    const renaming = generate('listAllAccounts', '');

    const outcome = await pickVetted();

    expect(outcome.conflict).toMatchObject({
      conflictingCommit: renaming,
      conflictingPaths: [clientPath, customPath],
      isMergeVetFailure: true,
    });
    expect(listRaised()).toEqual([['Repo/MergeVetFailed', 'warning']]);
  });
});

/**
 * A check under which a generated client returning `"a"` or `"b"` fails, as a generator change that
 * does not compile on this machine would: the tree before the pick passes, and the generated and
 * merged trees fail in the generated client alone.
 */
class ScriptedGeneratorCheck implements IIntegratedTreeCheck {
  /**
   * @param inner - the scripted check, for the custom-code rules.
   */
  constructor(private readonly inner: ScriptedTreeCheck) {}

  /** {@inheritDoc IIntegratedTreeCheck.check} */
  async check(request: IIntegratedTreeCheckRequest): Promise<IIntegratedTreeCheckOutcome> {
    const client = readFileSync(join(request.treeDirectory, clientPath), 'utf8');
    const isGeneratorBroken = client.includes('"a"') || client.includes('"b"');
    const outcome = await this.inner.check(request);
    const flaggedPaths = isGeneratorBroken
      ? [...new Set([...outcome.flaggedPaths, clientPath])].sort()
      : outcome.flaggedPaths;
    const errors = flaggedPaths.map((path) => `${path}: error TS2724`);
    return { ...outcome, isPassed: flaggedPaths.length === 0, flaggedPaths, errors };
  }
}
