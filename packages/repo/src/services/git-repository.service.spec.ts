import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';

import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { gitIdentityEnvironment } from '../constants/git-identity.constant.js';
import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import { RevisionNotFoundException } from '../exceptions/revision-not-found.exception.js';
import { GitRepositoryService } from './git-repository.service.js';

/**
 * Git by absolute path, so it runs with an environment holding only what each call sets: not even
 * `PATH`. Nothing a git hook exported (`GIT_DIR` under the pre-push `pnpm check`) reaches it, so
 * neither the service nor this spec's own setup can touch stainlex's repository.
 */
const gitExecutable = join(
  spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout.trim(),
  'git',
);

/**
 * Runs each request with `spawnSync`, records it, and gives the child exactly the request's
 * environment plus `extraEnvironment`: stricter than core's isolation, which keeps `PATH`. Core's
 * `ChildProcessService` is the production runner; repo cannot import core.
 */
class RecordingProcessRunner implements IProcessRunner {
  readonly requests: IChildProcessRequest[] = [];

  /**
   * @param extraEnvironment - variables added to every child, standing in for a user's environment.
   */
  constructor(private readonly extraEnvironment: Readonly<Record<string, string>> = {}) {}

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    const child = spawnSync(request.command, request.args, {
      cwd: request.cwd,
      env: { ...request.environment, ...this.extraEnvironment },
      encoding: 'utf8',
    });
    return Promise.resolve({
      exitCode: child.status,
      signal: child.signal,
      timedOut: false,
      spawnError: child.error?.message ?? null,
      stdout: child.stdout,
      stderr: child.stderr,
      output: child.stdout + child.stderr,
      outputHead: child.stdout + child.stderr,
      outputChars: child.stdout.length + child.stderr.length,
      isOutputCut: false,
    });
  }
}

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-git-repository-'));

/**
 * Runs one setup git command, isolated, with line endings kept as written.
 *
 * @param cwd - where it runs.
 * @param gitArguments - the subcommand and its arguments.
 * @param environment - variables on top of the fixed identity.
 * @returns what it printed on stdout, trimmed.
 */
function git(
  cwd: string,
  gitArguments: readonly string[],
  environment: Readonly<Record<string, string>> = {},
): string {
  const child = spawnSync(gitExecutable, ['-c', 'core.autocrlf=false', ...gitArguments], {
    cwd,
    env: { ...gitIdentityEnvironment, ...environment },
    encoding: 'utf8',
  });
  expect(child.stderr, `git ${gitArguments.join(' ')}`).not.toMatch(/fatal|error/);
  expect(child.status).toBe(0);
  return child.stdout.trim();
}

/**
 * Creates a repository on `branch` with one committed file per entry.
 *
 * @param name - the repository's directory name under the scratch directory.
 * @param branch - its initial branch.
 * @param files - each file's path and content.
 * @returns its path.
 */
function createRepository(
  name: string,
  branch: string,
  files: ReadonlyArray<[string, string]>,
): string {
  const repositoryPath = join(scratchDirectory, name);
  mkdirSync(repositoryPath);
  git(repositoryPath, ['init', '--quiet', `--initial-branch=${branch}`]);
  commitFiles(repositoryPath, files, 'first');
  return repositoryPath;
}

/**
 * Writes and commits files.
 *
 * @param repositoryPath - the repository.
 * @param files - each file's path and content.
 * @param message - the commit message.
 * @returns the new commit.
 */
function commitFiles(
  repositoryPath: string,
  files: ReadonlyArray<[string, string]>,
  message: string,
): string {
  for (const [path, content] of files) {
    mkdirSync(dirname(join(repositoryPath, path)), { recursive: true });
    writeFileSync(join(repositoryPath, path), content);
  }
  git(repositoryPath, ['add', '--all']);
  git(repositoryPath, ['commit', '--quiet', '-m', message]);
  return git(repositoryPath, ['rev-parse', 'HEAD']);
}

describe('GitRepositoryService', () => {
  let repositoryPath: string;
  let firstCommit: string;
  let secondCommit: string;

  beforeAll(() => {
    repositoryPath = createRepository('sdk', 'main', [['src/client.ts', 'export const a = 1;\n']]);
    firstCommit = git(repositoryPath, ['rev-parse', 'HEAD']);
    git(repositoryPath, ['tag', '--annotate', 'v1', '-m', 'v1']);
    secondCommit = commitFiles(
      repositoryPath,
      [['src/later.ts', 'export const b = 2;\n']],
      'second',
    );
  });

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('resolves an annotated tag to its commit, and a branch to its tip', async () => {
    const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);

    await expect(service.resolveRevision(repositoryPath, 'v1')).resolves.toBe(firstCommit);
    await expect(service.resolveRevision(repositoryPath, 'main')).resolves.toBe(secondCommit);
  });

  it.each(['no-such-branch', '--all'])(
    'throws RevisionNotFoundException for the unknown revision %s',
    async (revision) => {
      const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);

      const failure = await service
        .resolveRevision(repositoryPath, revision)
        .catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(RevisionNotFoundException);
      expect(failure).toMatchObject({ code: 'revisionNotFound', exitCode: 2, revision });
    },
  );

  it('throws GitCommandFailedException outside a repository', async () => {
    const notRepositoryPath = join(scratchDirectory, 'not-a-repository');
    mkdirSync(notRepositoryPath);
    const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);

    const failure = await service
      .resolveRevision(notRepositoryPath, 'main')
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(GitCommandFailedException);
    expect(failure).toMatchObject({ code: 'gitCommandFailed', exitCode: 1 });
  });

  it('archives a revision tree and leaves the repository untouched', async () => {
    const targetDirectory = join(scratchDirectory, 'archive-v1');
    const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);

    await service.archiveRevision(repositoryPath, 'v1', targetDirectory);

    expect(readdirSync(targetDirectory, { recursive: true }).sort()).toEqual([
      'src',
      join('src', 'client.ts'),
    ]);
    expect(readFileSync(join(targetDirectory, 'src', 'client.ts'), 'utf8')).toBe(
      'export const a = 1;\n',
    );
    expect(git(repositoryPath, ['status', '--porcelain'])).toBe('');
    expect(git(repositoryPath, ['ls-files'])).toBe('src/client.ts\nsrc/later.ts');
  });

  describe('findBaseline', () => {
    const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);

    it('takes the breaking-change-baseline tag before a newer release branch', async () => {
      const taggedPath = createRepository('tagged', 'main', [['README.md', 'a\n']]);
      const taggedCommit = git(taggedPath, ['rev-parse', 'HEAD']);
      git(taggedPath, ['tag', 'breaking-change-baseline']);
      commitFiles(taggedPath, [['README.md', 'b\n']], 'second');

      await expect(service.findBaseline(taggedPath, 'main')).resolves.toBe(taggedCommit);
    });

    it('takes the configured local release branch, not main, when there is no tag', async () => {
      const releasePath = createRepository('release', 'main', [['README.md', 'a\n']]);
      git(releasePath, ['switch', '--quiet', '--create', 'release']);
      const releaseCommit = commitFiles(releasePath, [['README.md', 'b\n']], 'release');

      await expect(service.findBaseline(releasePath, 'release')).resolves.toBe(releaseCommit);
    });

    it("takes the local release branch before origin's copy of it", async () => {
      const bothPath = createRepository('both', 'main', [['README.md', 'a\n']]);
      git(bothPath, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
      const localCommit = commitFiles(bothPath, [['README.md', 'b\n']], 'second');

      await expect(service.findBaseline(bothPath, 'main')).resolves.toBe(localCommit);
    });

    it("takes origin's release branch when there is no local one, as in a CI checkout", async () => {
      const ciPath = createRepository('ci', 'pull-request', [['README.md', 'a\n']]);
      const remoteCommit = git(ciPath, ['rev-parse', 'HEAD']);
      git(ciPath, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
      commitFiles(ciPath, [['README.md', 'b\n']], 'second');

      await expect(service.findBaseline(ciPath, 'main')).resolves.toBe(remoteCommit);
    });

    it('is null with neither the tag nor the release branch, as for a new SDK', async () => {
      const newPath = createRepository('new', 'trunk', [['README.md', 'a\n']]);
      git(newPath, ['tag', 'v0']);

      await expect(service.findBaseline(newPath, 'main')).resolves.toBeNull();
    });
  });

  it('archives into a relative target against the current directory, not the repository', async () => {
    const targetDirectory = join(scratchDirectory, 'archive-relative');
    const service = new GitRepositoryService(new RecordingProcessRunner(), gitExecutable);

    await service.archiveRevision(repositoryPath, 'v1', relative(process.cwd(), targetDirectory));

    expect(readFileSync(join(targetDirectory, 'src', 'client.ts'), 'utf8')).toBe(
      'export const a = 1;\n',
    );
    expect(git(repositoryPath, ['status', '--porcelain', '--ignored'])).toBe('');
  });

  it("ignores the user's global autocrlf", async () => {
    const globalConfigPath = join(scratchDirectory, 'global.gitconfig');
    writeFileSync(globalConfigPath, '[core]\n\tautocrlf = true\n');
    const userEnvironment = { GIT_CONFIG_GLOBAL: globalConfigPath };
    // The control: plain git, under that global config, writes the LF file with CRLF endings.
    const controlDirectory = join(scratchDirectory, 'control');
    const controlIndex = {
      ...userEnvironment,
      GIT_INDEX_FILE: join(scratchDirectory, 'control.index'),
    };
    spawnSync(gitExecutable, ['read-tree', 'v1'], { cwd: repositoryPath, env: controlIndex });
    spawnSync(gitExecutable, ['checkout-index', '--all', `--prefix=${controlDirectory}/`], {
      cwd: repositoryPath,
      env: controlIndex,
    });
    expect(readFileSync(join(controlDirectory, 'src', 'client.ts'), 'utf8')).toBe(
      'export const a = 1;\r\n',
    );
    const targetDirectory = join(scratchDirectory, 'archive-autocrlf');
    const service = new GitRepositoryService(
      new RecordingProcessRunner(userEnvironment),
      gitExecutable,
    );

    await service.archiveRevision(repositoryPath, 'v1', targetDirectory);

    const bytes = readFileSync(join(targetDirectory, 'src', 'client.ts'));
    expect(bytes.includes('\r')).toBe(false);
    expect(bytes.toString('utf8')).toBe('export const a = 1;\n');
  });

  it('runs every command isolated, with no system config, autocrlf off, the repository marked safe and the fixed identity', async () => {
    const runner = new RecordingProcessRunner();
    const service = new GitRepositoryService(runner, gitExecutable);
    const safeDirectory = `safe.directory=${resolve(repositoryPath).replaceAll('\\', '/')}`;

    await service.resolveRevision(repositoryPath, 'v1');
    await service.findBaseline(repositoryPath, 'main');
    await service.archiveRevision(repositoryPath, 'v1', join(scratchDirectory, 'archive-recorded'));

    expect(runner.requests.length).toBeGreaterThanOrEqual(5);
    for (const request of runner.requests) {
      expect(request).toMatchObject({
        command: gitExecutable,
        cwd: repositoryPath,
        isEnvironmentIsolated: true,
      });
      expect(request.args.slice(0, 4)).toEqual(['-c', 'core.autocrlf=false', '-c', safeDirectory]);
      expect(request.environment).toMatchObject({
        ...gitIdentityEnvironment,
        GIT_CONFIG_NOSYSTEM: '1',
      });
    }
  });
});
