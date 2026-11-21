import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { IIntegratedTreeCheckOutcome } from '../interfaces/i-integrated-tree-check-outcome.js';
import type { IIntegratedTreeCheckRequest } from '../interfaces/i-integrated-tree-check-request.js';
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

/**
 * A type check that fails a tree whose custom file imports a name the client no longer exports,
 * and every tree when told to, recording each tree it saw.
 */
class ScriptedTreeCheck implements IIntegratedTreeCheck {
  /** Each tree checked: whether it held the custom file, and whether its directory is gone now. */
  readonly checkedTrees: string[] = [];

  /** Whether every tree fails, as when the environment lacks the SDK's dependencies. */
  isFailingEverything = false;

  /** {@inheritDoc IIntegratedTreeCheck.check} */
  check(request: IIntegratedTreeCheckRequest): Promise<IIntegratedTreeCheckOutcome> {
    this.checkedTrees.push(request.treeDirectory);
    const client = readFileSync(join(request.treeDirectory, 'src/client.ts'), 'utf8');
    const hasCustom = existsSync(join(request.treeDirectory, customPath));
    const isBroken = hasCustom && !client.includes('listAccounts');
    const isPassed = !this.isFailingEverything && !isBroken;
    return Promise.resolve({
      isPassed,
      command: 'tsc --noEmit -p tsconfig.json',
      outputExcerpt: isPassed ? '' : "src/lib/report.ts(1,10): error TS2724: no 'listAccounts'",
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
 * Cherry-picks the queue with the scripted check vetting each pick.
 *
 * @returns how the queue ended.
 */
function pickVetted(): ReturnType<MergeChainService['pickQueue']> {
  return service.pickQueue(repositoryPath, 'next', 'generated', {
    onPicked: null,
    resolution: null,
    vetting: { check, target: 'typescript', collector },
  });
}

describe('MergeChainService post-merge vetting (task 570-V)', () => {
  beforeEach(() => {
    scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-merge-vet-spec-'));
    repositoryPath = createRepository(scratchDirectory, 'sdk', 'main', [
      ['src/client.ts', 'export function listAccounts(): string[] {\n  return [];\n}\n'],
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
    commitOn(
      'generated',
      [['src/client.ts', 'export function listAccounts(): string[] {\n  return [""];\n}\n']],
      'chore: update generated SDK',
    );

    const outcome = await pickVetted();

    expect(outcome.conflict).toBeNull();
    expect(outcome.landed).toHaveLength(1);
    expect(check.checkedTrees).toHaveLength(1);
    expect(check.checkedTrees.every((tree) => !existsSync(tree))).toBe(true);
    expect(collector.list()).toEqual([]);
  });

  it('sends a pick that merges cleanly but breaks custom code to review, with the branch unmoved', async () => {
    const nextBefore = git(repositoryPath, ['rev-parse', 'next']);
    const renaming = commitOn(
      'generated',
      [['src/client.ts', 'export function listAllAccounts(): string[] {\n  return [];\n}\n']],
      'chore: update generated SDK',
    );

    const outcome = await pickVetted();

    expect(outcome.landed).toEqual([]);
    expect(outcome.conflict).toEqual({
      previousGenerated: outcome.base,
      conflictingCommit: renaming,
      conflictingPaths: ['src/client.ts'],
    });
    expect(git(repositoryPath, ['rev-parse', 'next'])).toBe(nextBefore);
    expect(check.checkedTrees).toHaveLength(2);
    expect(check.checkedTrees.every((tree) => !existsSync(tree))).toBe(true);
    const [diagnostic] = collector.list();
    expect(collector.list()).toHaveLength(1);
    expect(diagnostic).toMatchObject({
      code: 'Repo/MergeVetFailed',
      severity: 'warning',
      target: 'typescript',
    });
    expect(diagnostic?.message).toContain(renaming);
    expect(diagnostic?.message).toContain('tsc --noEmit -p tsconfig.json');
    expect(diagnostic?.message).toContain('TS2724');
  });

  it('lands a pick when the generated tree alone fails the check too, raising an inconclusive Warning', async () => {
    check.isFailingEverything = true;
    const pick = commitOn(
      'generated',
      [['src/client.ts', 'export function listAccounts(): number[] {\n  return [];\n}\n']],
      'chore: update generated SDK',
    );

    const outcome = await pickVetted();

    expect(outcome.conflict).toBeNull();
    expect(outcome.landed).toEqual([pick]);
    expect(collector.list().map(({ code, severity }) => [code, severity])).toEqual([
      ['Repo/MergeVetInconclusive', 'warning'],
    ]);
    expect(collector.list()[0]?.message).toContain(pick);
  });
});
