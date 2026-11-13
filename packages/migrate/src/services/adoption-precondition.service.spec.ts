import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { GitRepositoryService, hostedStainlessBotName } from '@stainlex/repo';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { IStainlessRepository } from '../../../../test/support/interfaces/i-stainless-repository.js';
import { buildStainlessRepository } from '../../../../test/support/stainless-repo-builder.mjs';
import { appAccessManualStep } from '../constants/adoption-precondition.constant.js';
import { AdoptionRepositoryUnsafeException } from '../exceptions/adoption-repository-unsafe.exception.js';
import type { IAdoptionPreconditions } from '../interfaces/i-adoption-preconditions.js';
import type { IBotAuthorSeconds } from '../interfaces/i-bot-author-seconds.js';
import { AdoptionLayoutService } from './adoption-layout.service.js';
import { AdoptionPreconditionService } from './adoption-precondition.service.js';
import { gitExecutable, SpawnProcessRunner } from './git-process-runner.spec-support.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-adoption-precondition-'));
const gitRepositoryService = new GitRepositoryService(new SpawnProcessRunner(), gitExecutable);
const layoutService = new AdoptionLayoutService({ gitRepositoryService });
const service = new AdoptionPreconditionService({ gitRepositoryService });

interface ICheck {
  preconditions: IAdoptionPreconditions;
  diagnostics: readonly IDiagnostic[];
}

/** Runs git in a repository and returns stdout, trimmed. */
function git(repositoryPath: string, ...gitArguments: string[]): string {
  const child = spawnSync(gitExecutable, ['-C', repositoryPath, ...gitArguments], {
    encoding: 'utf8',
    env: {
      GIT_AUTHOR_NAME: 'customer',
      GIT_AUTHOR_EMAIL: 'customer@example.invalid',
      GIT_COMMITTER_NAME: 'customer',
      GIT_COMMITTER_EMAIL: 'customer@example.invalid',
    },
  });
  if (child.status !== 0) {
    throw new Error(`git ${gitArguments.join(' ')} failed: ${child.stderr}`);
  }
  return child.stdout.trim();
}

/** The newest and oldest author times, in whole seconds, of the commits the bot wrote. */
function readBotAuthorSeconds(repositoryPath: string): IBotAuthorSeconds {
  const seconds = git(repositoryPath, 'log', '--branches', '--format=%an %at')
    .split('\n')
    .filter((line) => line.startsWith(hostedStainlessBotName))
    .map((line) => Number(line.split(' ').at(-1)));
  return { newest: Math.max(...seconds), oldest: Math.min(...seconds) };
}

/**
 * Detects the layout, then checks the preconditions with a freeze at `frozenAtSeconds`, the way
 * `adopt` does: every ref is read in a scratch clone holding the repository's refs verbatim, and
 * only the clean-tree check reads the repository in place. Every case below therefore also shows
 * that the clone gives what an in-place read gave before task 620.
 */
async function check(sourcePath: string, frozenAtSeconds: number): Promise<ICheck> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const repositoryPath = mkdtempSync(join(scratchDirectory, 'scratch-clone-'));
  await gitRepositoryService.clones.cloneAllRefs(sourcePath, repositoryPath);
  const { layout } = await layoutService.detect({ repositoryPath, collector });
  if (layout === null) {
    throw new Error('the fixture was refused by the layout step');
  }
  const preconditions = await service.checkPreconditions({
    repositoryPath,
    sourcePath,
    layout,
    frozenAt: new Date(frozenAtSeconds * 1000),
    collector,
  });
  return { preconditions, diagnostics: collector.list() };
}

describe('AdoptionPreconditionService', () => {
  let botRepository: IStainlessRepository;
  let customerBotRepository: IStainlessRepository;
  let unintegrated: IStainlessRepository;

  beforeAll(() => {
    botRepository = buildStainlessRepository(scratchDirectory, 'bot', {
      layout: 'plain',
      botName: hostedStainlessBotName,
    });
    customerBotRepository = buildStainlessRepository(scratchDirectory, 'customer-bot', {
      layout: 'plain',
    });
    unintegrated = buildStainlessRepository(scratchDirectory, 'unintegrated', {
      layout: 'plain',
      unintegratedCommitCount: 1,
    });
  }, 120_000);

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('raises StainlessBotActive one second after --frozen-at, not before', async () => {
    const { newest, oldest } = readBotAuthorSeconds(botRepository.mirrorPath);

    const oneSecondAfter = await check(botRepository.mirrorPath, newest - 1);
    const atTheSameSecond = await check(botRepository.mirrorPath, newest);
    const before = await check(botRepository.mirrorPath, newest + 1);

    expect(oldest).toBeLessThanOrEqual(newest);
    expect(oneSecondAfter.diagnostics.map(({ code, severity }) => [code, severity])).toEqual([
      ['Adoption/StainlessBotActive', DiagnosticSeverity.error],
    ]);
    expect(atTheSameSecond.diagnostics).toEqual([]);
    expect(before.diagnostics).toEqual([]);
  });

  it('ignores commits another author wrote after the freeze', async () => {
    const { diagnostics } = await check(customerBotRepository.mirrorPath, 0);

    expect(diagnostics).toEqual([]);
  });

  it('raises GeneratedNotIntegrated for a generated commit the integrated branch lacks', async () => {
    const { diagnostics } = await check(unintegrated.mirrorPath, Number.MAX_SAFE_INTEGER / 1000);

    expect(diagnostics.map(({ code, severity }) => [code, severity])).toEqual([
      ['Adoption/GeneratedNotIntegrated', DiagnosticSeverity.fatal],
    ]);
    expect(diagnostics[0]?.message).toContain('1 generated commit');
  });

  it('prints the App write-access check as the runbook words it', async () => {
    const { preconditions } = await check(customerBotRepository.mirrorPath, 0);

    expect(preconditions.manualSteps).toEqual([appAccessManualStep]);
    expect(appAccessManualStep).toContain("remove the Stainless GitHub App's access");
    expect(appAccessManualStep).toContain('runbook D, step 13');
  });

  it('accepts a clean clone and a bare mirror', async () => {
    const clean = await check(customerBotRepository.workingPath, 0);
    const mirror = await check(customerBotRepository.mirrorPath, 0);

    expect(clean.diagnostics).toEqual([]);
    expect(mirror.diagnostics).toEqual([]);
  });

  it('refuses a dirty tree with exit 2 naming the branch', async () => {
    const repositoryPath = join(scratchDirectory, 'dirty');
    git(scratchDirectory, 'clone', '--quiet', customerBotRepository.workingPath, repositoryPath);
    writeFileSync(join(repositoryPath, 'uncommitted.txt'), 'x\n');

    const { preconditions } = await check(repositoryPath, 0);

    expect(preconditions.refusal).toBeInstanceOf(AdoptionRepositoryUnsafeException);
    expect(preconditions.refusal).toMatchObject({ exitCode: 2, branch: 'next' });
    expect(preconditions.refusal?.message).toContain('branch next');
  });

  /** Clones the mirror and checks `next` out as a local branch tracking `origin/next`. */
  function cloneMirror(name: string): string {
    const clonePath = join(scratchDirectory, name);
    git(scratchDirectory, 'clone', '--quiet', customerBotRepository.mirrorPath, clonePath);
    git(clonePath, 'checkout', '--quiet', '-B', 'next', 'origin/next');
    return clonePath;
  }

  it('refuses an integrated branch behind its mirror copy, saying to fast-forward', async () => {
    const behind = cloneMirror('behind');
    git(behind, 'reset', '--quiet', '--hard', 'HEAD~1');

    const { preconditions } = await check(behind, 0);

    expect(preconditions.refusal).toMatchObject({ exitCode: 2, branch: 'next' });
    expect(preconditions.refusal?.message).toContain("behind 'origin/next'");
    expect(preconditions.refusal?.message).toContain('fetch and fast-forward first');
    expect(preconditions.refusal?.message).not.toContain('force-pushed');
  });

  it('refuses an integrated branch that diverged from its mirror copy as force-pushed', async () => {
    const diverged = cloneMirror('diverged');
    git(diverged, 'reset', '--quiet', '--hard', 'HEAD~1');
    git(diverged, 'commit', '--quiet', '--allow-empty', '-m', 'rewritten history');

    const { preconditions } = await check(diverged, 0);

    expect(preconditions.refusal).toMatchObject({ exitCode: 2, branch: 'next' });
    expect(preconditions.refusal?.message).toContain("diverged from 'origin/next'");
    expect(preconditions.refusal?.message).toContain('force-pushed');
  });

  it('accepts an integrated branch ahead of its mirror copy', async () => {
    const ahead = cloneMirror('ahead');
    git(ahead, 'commit', '--quiet', '--allow-empty', '-m', 'customer work');

    const { preconditions, diagnostics } = await check(ahead, 0);

    expect(preconditions.refusal).toBeNull();
    expect(diagnostics).toEqual([]);
  });

  it('keeps the findings of preconditions 1 and 2 when precondition 4 refuses', async () => {
    const repositoryPath = join(scratchDirectory, 'findings-and-dirty');
    git(scratchDirectory, 'clone', '--quiet', unintegrated.workingPath, repositoryPath);
    writeFileSync(join(repositoryPath, 'uncommitted.txt'), 'x\n');

    const { preconditions, diagnostics } = await check(repositoryPath, 0);

    expect(diagnostics.map(({ code }) => code)).toEqual(['Adoption/GeneratedNotIntegrated']);
    expect(preconditions.refusal).toBeInstanceOf(AdoptionRepositoryUnsafeException);
  });

  it('reads the repository without writing to it', async () => {
    const snapshot = (): string =>
      [
        git(customerBotRepository.workingPath, 'for-each-ref'),
        git(customerBotRepository.workingPath, 'count-objects', '-v'),
        git(customerBotRepository.workingPath, 'status', '--porcelain'),
      ].join('\n');
    const before = snapshot();

    await check(customerBotRepository.workingPath, 0);

    expect(snapshot()).toBe(before);
  });
});
