import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createStainlexCore, DriftClass } from '@stainlex/core';
import { Ajv } from 'ajv';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { IAdoptableRepository } from '../../../../test/support/interfaces/i-adoptable-repository.js';
import type { IScriptedGithubApi } from '../../../../test/support/interfaces/i-scripted-github-api.js';
import { startScriptedGithubApi } from '../../../../test/support/scripted-github-api.mjs';
import { ExitCode } from '../enums/exit-code.enum.js';
import type { IAdoptJsonReport } from '../interfaces/i-adopt-json-report.js';
import { adoptResultSchema } from '../schemas/adopt-result.schema.js';
import {
  buildAdoptableRepository,
  buildBaselineTree,
  gitAs,
  hostedMockLine,
} from './cli-program.adopt-push.spec-support.js';
import { CliProgramService } from './cli-program.service.js';
import { CapturingReporter, FakeHostProcess } from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

/**
 * F46 `stainlex adopt` end to end through the CLI (task 628-W): a scripted TypeScript repository
 * whose G0 is stainlex's own build of the export, T1 built by core's real build, a scaffolding
 * drift accepted, G1 and N1 committed, the invariant, the report printed pretty and as JSON, an
 * internal drift whose parity check 1 compiles with the TypeScript writer check (and stays public:
 * TypeScript has no parity suite), `--push` to a bare mirror and the scripted
 * GitHub API, a resume after the forge failed, the adoption conflict review with a scripted 500,
 * its resume once merged, and the rollback after the push. No network: the forge is the localhost
 * fake (`GITHUB_API_URL`).
 */

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-cli-adopt-push-'));
const botIdentity = ['--bot-identity', 'acme-codegen[bot] <codegen@example.invalid>'];

/** How long one test may take: two real builds and a tsc compile of G0's tests, under load. */
const adoptTestTimeoutMs = 600_000;

let exportDirectory = '';
let baselineTree = '';
let api: IScriptedGithubApi;

/** One CLI run's exit code and output. */
interface IAdoptRun {
  exitCode: ExitCode;
  stdout: string;
  stderr: string;
}

/**
 * Runs `stainlex adopt <args>` with the real pipeline from the repository's start directory.
 *
 * @param repository - the repository, whose start directory stainlex runs in.
 * @param args - the arguments after `adopt r`.
 * @returns the exit code and output.
 */
async function runAdopt(
  repository: IAdoptableRepository,
  args: readonly string[],
): Promise<IAdoptRun> {
  const reporter = new CapturingReporter();
  const exitCode = await new CliProgramService(
    () =>
      createStainlexCore({ clock: { now: () => new Date(0) }, random: { nextFloat: () => 0.5 } }),
    reporter,
    new ExitCodeService(),
    new FakeHostProcess(),
  ).run(['node', 'stainlex', 'adopt', '../r', ...args], repository.startDirectory);
  return { exitCode, stdout: reporter.stdout, stderr: reporter.stderr };
}

/** The flags of a fresh adoption: the freeze after every commit, and the export's spec and config. */
function adoptionFlags(): string[] {
  return [
    '--frozen-at',
    new Date(Date.now() + 3_600_000).toISOString(),
    '--spec',
    join(exportDirectory, 'openapi.yml'),
    '--config',
    join(exportDirectory, 'stainless.yml'),
    ...botIdentity,
  ];
}

/**
 * Makes each pull request's head follow the mirror's branch, as GitHub serves it.
 *
 * @param mirrorPath - the bare mirror.
 */
function followMirror(mirrorPath: string): void {
  api.trackBranchTips((branch) => {
    const tip = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], {
      cwd: mirrorPath,
      encoding: 'utf8',
    });
    return tip.status === 0 ? tip.stdout.trim() : '0'.repeat(40);
  });
}

/** Every ref of a repository with its commit, and its status: what adopt must never change. */
function snapshotRepository(repositoryPath: string): string {
  return [
    gitAs(repositoryPath, 'customer', 'for-each-ref', '--format=%(refname) %(objectname)'),
    gitAs(repositoryPath, 'customer', 'status', '--porcelain'),
  ].join('\n');
}

beforeAll(async () => {
  [exportDirectory, baselineTree] = await buildBaselineTree(scratchDirectory);
}, adoptTestTimeoutMs);

beforeEach(async () => {
  api = await startScriptedGithubApi();
  vi.stubEnv('GITHUB_API_URL', api.origin);
  vi.stubEnv('GITHUB_TOKEN', 'token');
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await api.stop();
});

afterAll(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

describe('stainlex adopt end to end', { timeout: adoptTestTimeoutMs }, () => {
  it('adopts, prints the report, pushes one PR, resumes after the forge failed and rolls back', async () => {
    const repository = buildAdoptableRepository(scratchDirectory, baselineTree, 'scaffolding');
    const sourceBefore = snapshotRepository(repository.workingPath);
    const g0 = gitAs(repository.mirrorPath, 'customer', 'rev-parse', 'generated');
    const n0 = gitAs(repository.mirrorPath, 'customer', 'rev-parse', 'next');

    const pretty = await runAdopt(repository, adoptionFlags());

    expect(pretty).toMatchObject({ exitCode: ExitCode.success, stderr: '' });
    expect(pretty.stdout).toContain('Integration: G1 ');
    expect(pretty.stdout).toContain('# stainlex adopt report');
    expect(pretty.stdout).toContain('The drift does not touch the public surface.');
    expect(pretty.stdout).toContain('- Held: yes');
    expect(pretty.stdout).not.toContain('Adoption/');
    rmSync(join(repository.startDirectory, '.stainlex'), { recursive: true, force: true });
    followMirror(repository.mirrorPath);
    api.scriptFailure({ method: 'POST', path: '/repos/o/r/pulls', status: 500, message: 'down' });

    const failed = await runAdopt(repository, [...adoptionFlags(), '--push', '--format', 'json']);

    const document = JSON.parse(failed.stdout) as IAdoptJsonReport;
    expect(failed.exitCode).toBe(ExitCode.failed);
    expect(failed.stderr).toContain('500');
    expect(new Ajv({ allErrors: true }).validate(adoptResultSchema, document)).toBe(true);
    expect(document.drift?.classes).toContainEqual({
      driftClass: DriftClass.scaffolding,
      fileCount: 1,
      hunkCount: 1,
    });
    expect(document.invariant?.isHeld).toBe(true);
    expect(api.listPulls('o', 'r')).toEqual([]);
    const g1 = gitAs(repository.mirrorPath, 'customer', 'rev-parse', 'generated');
    expect(gitAs(repository.mirrorPath, 'customer', 'rev-parse', `${g1}^`)).toBe(g0);

    const resumed = await runAdopt(repository, ['--resume', '--push']);

    expect(resumed).toMatchObject({ exitCode: ExitCode.success, stderr: '' });
    expect(resumed.stdout).toContain('Push: generated, stainlex/adopt to ');
    expect(api.listPulls('o', 'r')).toHaveLength(1);
    expect(api.listPulls('o', 'r')[0]).toMatchObject({
      state: 'open',
      head: { ref: 'stainlex/adopt' },
      base: { ref: 'next' },
    });
    const n1 = gitAs(repository.mirrorPath, 'customer', 'rev-parse', 'stainlex/adopt');
    expect(gitAs(repository.mirrorPath, 'customer', 'rev-parse', 'generated')).toBe(g1);
    expect(gitAs(repository.mirrorPath, 'customer', 'rev-parse', 'next')).toBe(n0);
    expect(gitAs(repository.mirrorPath, 'customer', 'show', `${n1}:scripts/mock`)).not.toContain(
      hostedMockLine,
    );
    expect(gitAs(repository.mirrorPath, 'customer', 'show', `${n1}:src/custom/notes.ts`)).toBe(
      'export const note = 1;',
    );

    const rolledBack = await runAdopt(repository, ['--rollback']);

    expect(rolledBack).toMatchObject({ exitCode: ExitCode.success, stderr: '' });
    expect(rolledBack.stdout).toContain('Rollback: generated reverted by ');
    expect(api.listPulls('o', 'r')[0]?.state).toBe('closed');
    const reverted = gitAs(repository.mirrorPath, 'customer', 'rev-parse', 'generated');
    expect(gitAs(repository.mirrorPath, 'customer', 'rev-parse', `${reverted}^`)).toBe(g1);
    expect(gitAs(repository.mirrorPath, 'customer', 'rev-parse', `${reverted}^{tree}`)).toBe(
      gitAs(repository.mirrorPath, 'customer', 'rev-parse', `${g0}^{tree}`),
    );
    expect(existsSync(join(repository.startDirectory, '.stainlex', 'adopt', 'r'))).toBe(false);
    expect(snapshotRepository(repository.workingPath)).toBe(sourceBefore);
  });

  it('opens the conflict review after a scripted 500, then adopts the merged review', async () => {
    const repository = buildAdoptableRepository(scratchDirectory, baselineTree, 'conflict');
    followMirror(repository.mirrorPath);
    api.scriptFailure({ method: 'POST', path: '/repos/o/r/pulls', status: 500, message: 'down' });

    const failed = await runAdopt(repository, [...adoptionFlags(), '--push']);

    expect(failed.exitCode).toBe(ExitCode.failed);
    expect(failed.stdout).toContain('D conflicts in scripts/mock');
    expect(failed.stdout).toContain('Push: stopped (forgeRequestFailed)');
    expect(api.listPulls('o', 'r')).toEqual([]);
    const reviewHead = gitAs(
      repository.mirrorPath,
      'customer',
      'rev-parse',
      'generated--merge-conflict',
    );

    const reopened = await runAdopt(repository, ['--resume', '--push']);

    expect(reopened.exitCode).toBe(ExitCode.success);
    expect(reopened.stdout).toContain('Repo/ConflictPrOpened');
    expect(api.listPulls('o', 'r')).toHaveLength(1);
    expect(api.listPulls('o', 'r')[0]).toMatchObject({
      head: { ref: 'generated--merge-conflict' },
      base: { ref: 'integrated--merge-conflict' },
    });
    mergeReview(repository, reviewHead);

    const adopted = await runAdopt(repository, ['--resume', '--push']);

    expect(adopted).toMatchObject({ exitCode: ExitCode.success, stderr: '' });
    expect(adopted.stdout).toContain('- Held: yes');
    expect(api.listPulls('o', 'r').map(({ head }) => head.ref)).toEqual([
      'generated--merge-conflict',
      'stainlex/adopt',
    ]);
    const n1 = gitAs(repository.mirrorPath, 'customer', 'rev-parse', 'stainlex/adopt');
    expect(gitAs(repository.mirrorPath, 'customer', 'show', `${n1}:scripts/mock`)).toContain(
      'our own mirror',
    );
  });

  it('compiles the baseline tests against T1 with the TypeScript writer check for an internal drift', async () => {
    const repository = buildAdoptableRepository(scratchDirectory, baselineTree, 'internal');

    const run = await runAdopt(repository, [...adoptionFlags(), '--format', 'json']);

    const document = JSON.parse(run.stdout) as IAdoptJsonReport;
    const parityFindings = document.findings.filter(
      ({ code }) => code === 'Adoption/PublicSurfaceDrift',
    );
    expect(run.exitCode).toBe(ExitCode.failed);
    // Check 1's compile step ran with the writer check and passed; TypeScript has no parity suite,
    // so checks 1 and 3 report "not run" and the internal drift stays public (task 631, concern e).
    expect(parityFindings.map(({ message }) => message).join('\n')).toContain(
      "check 1's compile step passed",
    );
    expect(document.invariant).toBeNull();
  });

  it('refuses --push without --bot-identity, and --resume with --rollback', async () => {
    const repository = buildAdoptableRepository(scratchDirectory, baselineTree, 'scaffolding');
    const flags = adoptionFlags().slice(0, -2);

    const withoutBot = await runAdopt(repository, [...flags, '--push']);
    const both = await runAdopt(repository, ['--resume', '--rollback']);

    expect(withoutBot.exitCode).toBe(ExitCode.usage);
    expect(withoutBot.stderr).toContain('--push needs --bot-identity');
    expect(both.exitCode).toBe(ExitCode.usage);
    expect(both.stderr).toContain('--resume or --rollback, not both');
  });
});

/**
 * Merges the adoption conflict review as a reviewer would: in a clone of the mirror, merges its
 * head into its base, keeping the customer's line in the conflicting file, and pushes the base.
 *
 * @param repository - the repository, whose mirror holds the review's branches.
 * @param reviewHead - the review's head, G1.
 */
function mergeReview(repository: IAdoptableRepository, reviewHead: string): void {
  const reviewClone = join(scratchDirectory, 'review');
  gitAs(scratchDirectory, 'reviewer', 'clone', '--quiet', repository.mirrorPath, reviewClone);
  gitAs(reviewClone, 'reviewer', 'checkout', '--quiet', 'integrated--merge-conflict');
  // The merge stops on the conflict, exit 1; the reviewer resolves it to the customer's line.
  spawnSync(
    'git',
    [
      '-c',
      'user.name=reviewer',
      '-c',
      'user.email=r@example.invalid',
      'merge',
      '--no-edit',
      reviewHead,
    ],
    {
      cwd: reviewClone,
      encoding: 'utf8',
    },
  );
  gitAs(reviewClone, 'reviewer', 'checkout', '--ours', '--', 'scripts/mock');
  gitAs(reviewClone, 'reviewer', 'add', '--all');
  gitAs(reviewClone, 'reviewer', 'commit', '--quiet', '--no-edit');
  gitAs(reviewClone, 'reviewer', 'push', '--quiet', 'origin', 'integrated--merge-conflict');
}
