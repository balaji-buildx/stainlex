import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createStainlexCore, EnvService } from '@stainlex/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { replaceOnce } from '../../../../test/support/replace-once.mjs';
import { ExitCode } from '../enums/exit-code.enum.js';
import { CliProgramService } from './cli-program.service.js';
import { CapturingReporter, FakeHostProcess } from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);

/** The scratch directories `build --integrate` builds in start with this. */
const scratchPrefix = 'stainlex-integrate-';

/** The sentinel's text: the spec checks the clone's working tree keeps it byte for byte. */
const sentinelText = 'hand-written notes\n';

/** One CLI run: its exit code and what it printed. */
interface IIntegrateRun {
  exitCode: ExitCode;
  stdout: string;
}

/**
 * `stainlex build --integrate` through the real pipeline: the acme fixture, whose TypeScript output
 * path is a local clone of a local bare repository named `acme/acme-sdk.git`. Every repository is
 * temporary and removed after each test. One build runs `tsc`, so the file is a `unit-process`
 * spec.
 */
describe('stainlex build --integrate', () => {
  let root: string;
  let workspace: string;
  let clone: string;
  let remote: string;

  /**
   * Runs git in a directory in an isolated environment, so no `GIT_*` variable a git hook exported reaches it.
   *
   * @param cwd - where it runs.
   * @param args - the subcommand and its arguments.
   * @returns what it printed on stdout, trimmed.
   */
  function git(cwd: string, args: readonly string[]): string {
    const child = spawnSync('git', ['-c', 'core.autocrlf=false', ...args], {
      cwd,
      encoding: 'utf8',
      env: new EnvService().resolveIsolatedEnvironment({
        GIT_AUTHOR_NAME: 'spec',
        GIT_AUTHOR_EMAIL: 'spec@example.invalid',
        GIT_COMMITTER_NAME: 'spec',
        GIT_COMMITTER_EMAIL: 'spec@example.invalid',
      }),
    });
    expect(child.status, `git ${args.join(' ')}: ${child.stderr}`).toBe(0);
    return child.stdout.trim();
  }

  /** Lists the scratch directories `--integrate` has in the OS temp directory right now. */
  function listScratchDirectories(): string[] {
    return readdirSync(tmpdir()).filter((name) => name.startsWith(scratchPrefix));
  }

  /**
   * Runs the CLI in the workspace.
   *
   * @param args - the arguments after `stainlex`.
   */
  async function runCli(args: readonly string[]): Promise<IIntegrateRun> {
    const reporter = new CapturingReporter();
    const exitCode = await new CliProgramService(
      () =>
        createStainlexCore({ clock: { now: () => new Date(0) }, random: { nextFloat: () => 0.5 } }),
      reporter,
      new ExitCodeService(),
      new FakeHostProcess(),
    ).run(['node', 'stainlex', ...args, '--format', 'json'], workspace);
    return { exitCode, stdout: reporter.stdout };
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-build-integrate-spec-'));
    workspace = join(root, 'workspace');
    cpSync(fixtureDirectory, workspace, { recursive: true });
    const configPath = join(workspace, 'stainless.yml');
    writeFileSync(
      configPath,
      replaceOnce(
        readFileSync(configPath, 'utf8'),
        'typescript: { package_name: acme }',
        'typescript: { package_name: acme, production_repo: acme/acme-sdk#main }',
      ),
    );
    remote = join(root, 'remotes', 'acme', 'acme-sdk.git');
    mkdirSync(remote, { recursive: true });
    git(remote, ['init', '--quiet', '--bare', '--initial-branch=main']);
    git(remote, ['config', 'receive.denyNonFastForwards', 'true']);
    clone = join(workspace, 'out', 'typescript');
    mkdirSync(clone, { recursive: true });
    git(clone, ['init', '--quiet', '--initial-branch=main']);
    writeFileSync(join(clone, 'custom.ts'), 'export const custom = 1;\n');
    git(clone, ['add', '--all']);
    git(clone, ['commit', '--quiet', '-m', 'custom code']);
    git(clone, ['remote', 'add', 'origin', remote]);
    git(clone, ['branch', 'generated']);
    git(clone, ['push', '--quiet', 'origin', 'main', 'generated']);
    writeFileSync(join(clone, 'notes.txt'), sentinelText);
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('commits the build onto generated and leaves the clone, its branches and its working tree alone', async () => {
    const mainBefore = git(clone, ['rev-parse', 'main']);
    const generatedBefore = git(clone, ['rev-parse', 'generated']);
    const scratchBefore = listScratchDirectories();

    const run = await runCli(['build', '--integrate', '--skip-tests']);

    expect(JSON.parse(run.stdout)).toMatchObject({ isFailing: false, error: null });
    expect(run.exitCode).toBe(ExitCode.success);
    const generatedAfter = git(clone, ['rev-parse', 'generated']);
    expect(generatedAfter).not.toBe(generatedBefore);
    expect(git(clone, ['rev-list', '--count', `${generatedBefore}..generated`])).toBe('1');
    expect(git(clone, ['ls-tree', '--name-only', 'generated', '--', 'package.json'])).toBe(
      'package.json',
    );
    expect(git(clone, ['log', '-1', '--format=%B', 'generated'])).toMatch(
      /Stainlex-Generator: .+\nStainlex-Spec-Hash: [0-9a-f]{32}\nStainlex-Config-Hash: [0-9a-f]{32}/,
    );
    expect(git(clone, ['rev-parse', 'main'])).toBe(mainBefore);
    expect(git(clone, ['rev-parse', 'HEAD'])).toBe(mainBefore);
    expect(git(clone, ['status', '--porcelain'])).toBe('?? notes.txt');
    expect(readFileSync(join(clone, 'notes.txt'), 'utf8')).toBe(sentinelText);
    expect(existsSync(join(clone, 'package.json'))).toBe(false);
    expect(listScratchDirectories()).toEqual(scratchBefore);
  });

  it('commits nothing the second time with the same inputs, and --push sends generated to origin', async () => {
    await runCli(['build', '--integrate', '--skip-tests', '--push']);
    const generated = git(clone, ['rev-parse', 'generated']);

    const again = await runCli(['build', '--integrate', '--skip-tests']);

    expect(again.exitCode).toBe(ExitCode.success);
    expect(git(clone, ['rev-parse', 'generated'])).toBe(generated);
    expect(git(remote, ['rev-parse', 'generated'])).toBe(generated);
    expect(git(remote, ['rev-parse', 'main'])).toBe(git(clone, ['rev-parse', 'main']));
  });

  it('refuses an output path that is not a git repository and writes nothing', async () => {
    rmSync(join(clone, '.git'), { recursive: true, force: true });
    const listingBefore = readdirSync(join(workspace, 'out')).sort();

    const run = await runCli(['build', '--integrate', '--skip-tests']);

    expect(run.exitCode).toBe(ExitCode.usage);
    expect(JSON.parse(run.stdout)).toMatchObject({ error: { code: 'integrateRepoInvalid' } });
    expect(readdirSync(join(workspace, 'out')).sort()).toEqual(listingBefore);
    expect(readdirSync(clone).sort()).toEqual(['custom.ts', 'notes.txt']);
  });

  it('refuses a clone of another repository', async () => {
    git(clone, ['remote', 'set-url', 'origin', join(root, 'remotes', 'other', 'sdk.git')]);
    const generatedBefore = git(clone, ['rev-parse', 'generated']);

    const run = await runCli(['build', '--integrate', '--skip-tests']);

    expect(run.exitCode).toBe(ExitCode.usage);
    expect(JSON.parse(run.stdout)).toMatchObject({ error: { code: 'integrateRepoInvalid' } });
    expect(git(clone, ['rev-parse', 'generated'])).toBe(generatedBefore);
  });

  it('refuses --push or --resume without --integrate, and --resume with it, as usage errors', async () => {
    const push = await runCli(['build', '--push']);
    const resume = await runCli(['build', '--resume']);
    const resumeIntegrating = await runCli(['build', '--integrate', '--resume']);

    expect(push.exitCode).toBe(ExitCode.usage);
    expect(resume.exitCode).toBe(ExitCode.usage);
    expect(resumeIntegrating.exitCode).toBe(ExitCode.usage);
  });

  it('still refuses a plain build into a clone: the .git refusal is unchanged without --integrate', async () => {
    const run = await runCli(['build', '--skip-tests']);

    expect(run.exitCode).toBe(ExitCode.usage);
    expect(JSON.parse(run.stdout)).toMatchObject({ error: { code: 'outputPathNotOwned' } });
    expect(git(clone, ['rev-parse', 'HEAD'])).toBe(git(clone, ['rev-parse', 'main']));
  });
});
