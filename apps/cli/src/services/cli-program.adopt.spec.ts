import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createStainlexCore } from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { IStainlessRepository } from '../../../../test/support/interfaces/i-stainless-repository.js';
import { buildStainlessRepository } from '../../../../test/support/stainless-repo-builder.mjs';
import { ExitCode } from '../enums/exit-code.enum.js';
import { CliProgramService } from './cli-program.service.js';
import { CapturingReporter, FakeHostProcess } from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-cli-adopt-'));
const frozen = ['--frozen-at', '2026-01-01T00:00:00Z'];

/** Runs `stainlex <args>` from the scratch directory with the real pipeline. */
async function runCli(
  args: readonly string[],
): Promise<{ exitCode: ExitCode; stdout: string; stderr: string }> {
  const reporter = new CapturingReporter();
  const exitCode = await new CliProgramService(
    () =>
      createStainlexCore({
        clock: { now: () => new Date(0) },
        random: { nextFloat: () => 0.5 },
      }),
    reporter,
    new ExitCodeService(),
    new FakeHostProcess(),
  ).run(['node', 'stainlex', ...args], scratchDirectory);
  return { exitCode, stdout: reporter.stdout, stderr: reporter.stderr };
}

describe('stainlex adopt', () => {
  let stlc: IStainlessRepository;
  let castiron: IStainlessRepository;

  beforeAll(() => {
    stlc = buildStainlessRepository(scratchDirectory, 'stlc', { layout: 'stlc' });
    castiron = buildStainlessRepository(scratchDirectory, 'castiron', { layout: 'castiron' });
  }, 60_000);

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('prints the layout of a repo and exits 0', async () => {
    const run = await runCli(['adopt', stlc.mirrorPath, ...frozen]);

    expect(run).toMatchObject({ exitCode: ExitCode.success, stderr: '' });
    expect(run.stdout).toContain('Layout: stlc (integrated branch next).');
    expect(run.stdout).toContain('cross-check C0');
  });

  it('resolves a relative repo against where stainlex was run', async () => {
    const run = await runCli(['adopt', 'stlc.git', ...frozen]);

    expect(run.exitCode).toBe(ExitCode.success);
  });

  it('prints the App write-access check as a manual step', async () => {
    const run = await runCli(['adopt', stlc.mirrorPath, ...frozen]);

    expect(run.stdout).toContain('runbook D, step 13');
  });

  it.each([[[]], [['--frozen-at', 'last tuesday']]])(
    'exits 2 when --frozen-at is missing or not a time: %j',
    async (flags: readonly string[]) => {
      const run = await runCli(['adopt', stlc.mirrorPath, ...flags]);

      expect(run.exitCode).toBe(ExitCode.usage);
      expect(run.stderr).toContain('--frozen-at');
    },
  );

  it('exits 2 for a dirty tree, naming the branch', async () => {
    writeFileSync(join(stlc.workingPath, 'uncommitted.txt'), 'x\n');

    const run = await runCli(['adopt', stlc.workingPath, ...frozen]);

    expect(run.exitCode).toBe(ExitCode.usage);
    expect(run.stderr).toContain('branch next');
  });

  it('exits 1 on the foreign-generator refusal', async () => {
    const run = await runCli(['adopt', castiron.mirrorPath, ...frozen]);

    expect(run.exitCode).toBe(ExitCode.failed);
    expect(run.stdout).toContain('Adoption/ForeignGenerator');
  });

  it('exits 1 for a path that is not a git repository', async () => {
    const run = await runCli(['adopt', scratchDirectory, ...frozen]);

    expect(run.exitCode).toBe(ExitCode.failed);
  });

  it('exits 2 under --format json, which adopt has no report for yet', async () => {
    const run = await runCli(['--format', 'json', 'adopt', stlc.mirrorPath, ...frozen]);

    expect(run.exitCode).toBe(ExitCode.usage);
  });
});
