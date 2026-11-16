import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';
import { expect } from 'vitest';

import { gitIdentityEnvironment } from '../constants/git-identity.constant.js';

/**
 * Git by absolute path, so it runs with an environment holding only what each call sets: not even
 * `PATH`. Nothing a git hook exported (`GIT_DIR` under the pre-push `pnpm check`) reaches it, so
 * neither the service nor this spec's own setup can touch stainlex's repository.
 */
export const gitExecutable = join(
  spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout.trim(),
  'git',
);

/**
 * Runs each request with `spawnSync`, records it, and gives the child exactly the request's
 * environment plus `extraEnvironment`: stricter than core's isolation, which keeps `PATH`. Core's
 * `ChildProcessService` is the production runner; repo cannot import core.
 */
export class RecordingProcessRunner implements IProcessRunner {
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
      input: request.stdin,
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

/**
 * Runs one setup git command, isolated, with line endings kept as written.
 *
 * @param cwd - where it runs.
 * @param gitArguments - the subcommand and its arguments.
 * @param environment - variables on top of the fixed identity.
 * @returns what it printed on stdout, trimmed.
 */
export function git(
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
 * @param parentDirectory - the directory the repository is created in.
 * @param name - the repository's directory name under it.
 * @param branch - its initial branch.
 * @param files - each file's path and content.
 * @returns its path.
 */
export function createRepository(
  parentDirectory: string,
  name: string,
  branch: string,
  files: ReadonlyArray<[string, string]>,
): string {
  const repositoryPath = join(parentDirectory, name);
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
export function commitFiles(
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

/**
 * Reads a blob untrimmed, with git isolated as {@link git} runs it.
 *
 * @param repositoryPath - the repository.
 * @param revisionPath - `<revision>:<path>`.
 * @returns its content.
 */
export function readBlob(repositoryPath: string, revisionPath: string): string {
  return spawnSync(gitExecutable, ['show', revisionPath], {
    cwd: repositoryPath,
    env: gitIdentityEnvironment,
    encoding: 'utf8',
  }).stdout;
}

/** Runs git as the recording runner does, but fails the commit that lands a pick. */
export class FailingCommitRunner extends RecordingProcessRunner {
  override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    if (request.args.includes('commit') && request.args.includes('-C')) {
      return super.run({ ...request, args: [...request.args, '--no-such-option'] });
    }
    return super.run(request);
  }
}
