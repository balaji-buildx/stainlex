import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  ChildProcessService,
  childProcessKillGraceMs,
  EnvService,
  type IChildProcessOutcome,
} from '../../packages/core/src/index.js';

import type { IToolRunOptions } from './interfaces/i-registry-fakes.js';

const childProcessService = new ChildProcessService(new EnvService(), childProcessKillGraceMs);

/** How long one tool may run: a cold `go get` took 8-18 s on a loaded machine (spike 554). */
const toolTimeoutMs = 120_000;

/** The cap on a tool's kept output: enough to read a failure and a small result. */
const toolOutputLimitChars = 200_000;

/**
 * Runs one tool to completion through the real process runner and requires it to succeed.
 *
 * @param command - the executable, run directly and never through a shell.
 * @param args - its arguments.
 * @param options - its working directory, extra variables and whether its environment is isolated.
 * @returns how it ended; its exit code is 0.
 * @throws Error naming the command and its output when it fails to start, times out or exits non-zero.
 */
export async function runTool(
  command: string,
  args: readonly string[],
  options: IToolRunOptions,
): Promise<IChildProcessOutcome> {
  const outcome = await childProcessService.run({
    command,
    args,
    cwd: options.cwd,
    environment: options.environment ?? {},
    timeoutMs: toolTimeoutMs,
    outputLimitChars: toolOutputLimitChars,
    isEnvironmentIsolated: options.isIsolated ?? false,
  });
  if (outcome.exitCode !== 0) {
    const reason =
      outcome.spawnError ?? (outcome.timedOut ? 'timed out' : `exit ${outcome.exitCode}`);
    throw new Error(`${command} ${args.join(' ')} failed (${reason}):\n${outcome.output}`);
  }
  return outcome;
}

/**
 * Runs one `git` call against one repository, with an isolated environment.
 *
 * @param repositoryDirectory - the repository's working directory.
 * @param args - the arguments after `git`.
 * @returns how it ended; its exit code is 0.
 * @remarks
 * The child gets only `PATH` and the few variables every child needs, plus explicit `GIT_DIR`,
 * `GIT_WORK_TREE` and `GIT_INDEX_FILE` for this repository and no system configuration. A `GIT_*`
 * variable a commit hook exported, or a user's own configuration, can therefore never reach it.
 */
export function runGit(
  repositoryDirectory: string,
  args: readonly string[],
): Promise<IChildProcessOutcome> {
  return runTool('git', args, {
    cwd: repositoryDirectory,
    environment: {
      GIT_DIR: join(repositoryDirectory, '.git'),
      GIT_WORK_TREE: repositoryDirectory,
      GIT_INDEX_FILE: join(repositoryDirectory, '.git', 'index'),
      GIT_CONFIG_NOSYSTEM: '1',
    },
    isIsolated: true,
  });
}

/**
 * Finds npm's CLI script beside the Node that runs the spec, so npm runs through `process.execPath`
 * with no shell: Windows installs `npm` as a `.cmd` file, which the process runner never starts.
 *
 * @returns the absolute path of `npm-cli.js`.
 */
export function findNpmCli(): string {
  const nodeDirectory = dirname(process.execPath);
  const candidates = [
    join(nodeDirectory, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(nodeDirectory, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (found === undefined) {
    throw new Error(`npm-cli.js is in none of: ${candidates.join(', ')}`);
  }
  return found;
}
