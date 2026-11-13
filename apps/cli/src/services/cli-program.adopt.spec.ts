import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createStainlexCore } from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

import type { IStainlessRepository } from '../../../../test/support/interfaces/i-stainless-repository.js';
import { buildStainlessRepository } from '../../../../test/support/stainless-repo-builder.mjs';
import { ExitCode } from '../enums/exit-code.enum.js';
import { CliProgramService } from './cli-program.service.js';
import { CapturingReporter, FakeHostProcess } from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-cli-adopt-'));
const frozen = ['--frozen-at', '2026-01-01T00:00:00Z'];
const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const referenceCache = join(repositoryRoot, 'test', 'reference', '.cache');
const isaacusSpecPath = join(referenceCache, 'isaacus-7055efce-openapi.yml');
const isaacusStatsPath = join(referenceCache, 'isaacus-python-12b6674c-source', '.stats.yml');
const isaacusConfigPath = join(
  repositoryRoot,
  'test',
  'fixtures',
  'config',
  'real',
  'isaacus-dev-openapi',
  'stainless.yml',
);

/**
 * Reads a pinned file from the reference cache.
 *
 * @throws Error naming `pnpm reference:fetch` when it is not cached: a pinned fixture is never skipped.
 */
function readCachedText(path: string): string {
  if (!existsSync(path)) {
    throw new Error(`${path} is not cached. Run pnpm reference:fetch once (it needs the network).`);
  }
  return readFileSync(path, 'utf8');
}

/** Git by absolute path, so a child gets an environment holding only what each call sets. */
const gitExecutable = join(
  spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout.trim(),
  'git',
);

/** Runs git in a working clone as the customer, failing on a non-zero exit. */
function git(cwd: string, ...gitArguments: string[]): void {
  const child = spawnSync(gitExecutable, ['-c', 'core.autocrlf=false', ...gitArguments], {
    cwd,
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
}

/**
 * Builds a working clone whose G0 writes `stats` as `.stats.yml`, cherry-picked onto `next` so
 * every generated commit is integrated and the tree stays clean.
 */
function buildRepositoryWithStats(
  name: string,
  layout: 'hashesPresent' | 'plain',
  stats: string,
): string {
  const { workingPath } = buildStainlessRepository(scratchDirectory, name, { layout });
  git(workingPath, 'checkout', '--quiet', 'generated');
  writeFileSync(join(workingPath, '.stats.yml'), stats);
  git(workingPath, 'commit', '--quiet', '--all', '-m', 'chore: update stats');
  git(workingPath, 'checkout', '--quiet', 'next');
  git(workingPath, 'cherry-pick', 'generated');
  return workingPath;
}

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
  let isaacus: string;
  let hashless: string;

  beforeAll(() => {
    stlc = buildStainlessRepository(scratchDirectory, 'stlc', { layout: 'stlc' });
    castiron = buildStainlessRepository(scratchDirectory, 'castiron', { layout: 'castiron' });
    isaacus = buildRepositoryWithStats(
      'isaacus',
      'hashesPresent',
      readCachedText(isaacusStatsPath),
    );
    hashless = buildRepositoryWithStats('hashless', 'plain', 'configured_endpoints: 5\n');
  }, 60_000);

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('prints the layout of a repo, and exits 1 as unpinned with no --spec and --config', async () => {
    const run = await runCli(['adopt', stlc.mirrorPath, ...frozen]);

    expect(run).toMatchObject({ exitCode: ExitCode.failed, stderr: '' });
    expect(run.stdout).toContain('Layout: stlc (integrated branch next).');
    expect(run.stdout).toContain('cross-check C0');
    expect(run.stdout).toContain('Inputs, rung 1: skipped.');
    expect(run.stdout).toContain('Adoption/InputsUnpinned');
  });

  it('resolves a relative repo against where stainlex was run', async () => {
    const run = await runCli(['adopt', 'stlc.git', ...frozen]);

    expect(run.exitCode).toBe(ExitCode.failed);
    expect(run.stdout).toContain('Layout: stlc (integrated branch next).');
  });

  it('pins isaacus-python from --spec and --config and exits 0', async () => {
    const run = await runCli([
      '--spec',
      isaacusSpecPath,
      '--config',
      isaacusConfigPath,
      'adopt',
      isaacus,
      ...frozen,
    ]);

    expect(run).toMatchObject({ exitCode: ExitCode.success, stderr: '' });
    expect(run.stdout).toContain('Inputs, rung 2: pinned.');
    expect(run.stdout).toContain('Inputs, rung 3: passed. configured_endpoints 5 equals');
  });

  it.each([
    ['a reasoned entry suppresses', '[{ reason: checked against the export }]', ExitCode.success],
    ['true does not suppress', 'true', ExitCode.failed],
  ])(
    'confirms count-only inputs only with a reason: %s',
    async (_label: string, entry: string, exitCode: ExitCode) => {
      const configPath = join(scratchDirectory, `reasoned-${String(exitCode)}.yml`);
      const ignored = `diagnostics:\n  ignored:\n    Adoption/InputsUnpinned: ${entry}\n`;
      writeFileSync(configPath, `${readFileSync(isaacusConfigPath, 'utf8')}\n${ignored}`);
      const run = await runCli([
        '--spec',
        isaacusSpecPath,
        '--config',
        configPath,
        'adopt',
        hashless,
        ...frozen,
      ]);

      expect(run.exitCode).toBe(exitCode);
      expect(run.stdout).toContain('Inputs, rung 3: passed.');
      expect(run.stdout.includes('Adoption/InputsUnpinned')).toBe(exitCode === ExitCode.failed);
    },
  );

  it('compares --transformed-spec with stainlex transformed spec as parsed data (rung 5)', async () => {
    const reformatted = join(scratchDirectory, 'transformed.json');
    writeFileSync(reformatted, JSON.stringify(parseYaml(readCachedText(isaacusSpecPath))));
    const changed = join(scratchDirectory, 'transformed-changed.yml');
    writeFileSync(
      changed,
      readCachedText(isaacusSpecPath).replace('title: Isaacus API', 'title: Isaacus API v2'),
    );
    const flags = ['--spec', isaacusSpecPath, '--config', isaacusConfigPath, 'adopt', isaacus];

    const same = await runCli([...flags, '--transformed-spec', reformatted, ...frozen]);
    const different = await runCli([...flags, '--transformed-spec', changed, ...frozen]);

    expect(same.stdout).toContain('Inputs, rung 5: passed.');
    expect(same.exitCode).toBe(ExitCode.success);
    expect(different.stdout).toContain('Inputs, rung 5: failed.');
    expect(different.stdout).toContain('Adoption/InputHashMismatch');
  });

  it.each([['--transformed-spec'], ['--config-repo']])(
    'exits 2 naming the path when %s names nothing, never reading it as a missing flag',
    async (flag: string) => {
      const run = await runCli(['adopt', stlc.mirrorPath, flag, 'no-such-input.yml', ...frozen]);

      expect(run.exitCode).toBe(ExitCode.usage);
      expect(run.stderr).toContain(`${flag} names no-such-input.yml, which does not exist`);
    },
  );

  it('exits 2 for --spec without --config', async () => {
    const run = await runCli(['--spec', isaacusSpecPath, 'adopt', stlc.mirrorPath, ...frozen]);

    expect(run.exitCode).toBe(ExitCode.usage);
    expect(run.stderr).toContain('--spec and --config together');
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
