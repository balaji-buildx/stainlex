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
function readBotAuthorSeconds(repositoryPath: string): { newest: number; oldest: number } {
  const seconds = git(repositoryPath, 'log', '--branches', '--format=%an %at')
    .split('\n')
    .filter((line) => line.startsWith(hostedStainlessBotName))
    .map((line) => Number(line.split(' ').at(-1)));
  return { newest: Math.max(...seconds), oldest: Math.min(...seconds) };
}

/** Detects the layout, then checks the preconditions with a freeze at `frozenAtSeconds`. */
async function check(repositoryPath: string, frozenAtSeconds: number): Promise<ICheck> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const { layout } = await layoutService.detect({ repositoryPath, collector });
  if (layout === null) {
    throw new Error('the fixture was refused by the layout step');
  }
  const preconditions = await service.check({
    repositoryPath,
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

    const failure = await check(repositoryPath, 0).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AdoptionRepositoryUnsafeException);
    expect(failure).toMatchObject({ exitCode: 2, branch: 'next' });
    expect((failure as Error).message).toContain('branch next');
  });

  it('refuses an integrated tip that does not contain the mirror tip, and accepts one ahead', async () => {
    const rewound = join(scratchDirectory, 'rewound');
    const ahead = join(scratchDirectory, 'ahead');
    for (const clonePath of [rewound, ahead]) {
      git(scratchDirectory, 'clone', '--quiet', customerBotRepository.mirrorPath, clonePath);
      git(clonePath, 'checkout', '--quiet', '-B', 'next', 'origin/next');
    }
    git(rewound, 'reset', '--quiet', '--hard', 'HEAD~1');
    git(ahead, 'commit', '--quiet', '--allow-empty', '-m', 'customer work');

    const failure = await check(rewound, 0).catch((error: unknown) => error);
    const accepted = await check(ahead, 0);

    expect(failure).toBeInstanceOf(AdoptionRepositoryUnsafeException);
    expect(failure).toMatchObject({ exitCode: 2, branch: 'next' });
    expect(accepted.diagnostics).toEqual([]);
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
