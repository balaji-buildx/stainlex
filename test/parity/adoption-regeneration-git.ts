import { spawnSync } from 'node:child_process';

import { EnvService } from '@stainlex/core';

/** G0's author: the customer's former codegen bot, never the hosted Stainless bot. */
export const generatedAuthor = 'acme-codegen-legacy[bot]';

/** The customer, who writes custom code and releases on `next`. */
export const customerAuthor = 'sdk-owner';

/**
 * Spawns git with an isolated environment and `core.autocrlf=false`.
 *
 * @param cwd - where it runs.
 * @param args - the subcommand and its arguments.
 * @param name - the author and committer name.
 * @returns the finished child.
 */
export function spawnGit(
  cwd: string,
  args: readonly string[],
  name = customerAuthor,
): ReturnType<typeof spawnSync> & { stdout: string; stderr: string } {
  const email = `${name.replace(/\W/gu, '')}@example.invalid`;
  return spawnSync('git', ['-c', 'core.autocrlf=false', ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    env: new EnvService().resolveIsolatedEnvironment({
      GIT_AUTHOR_NAME: name,
      GIT_AUTHOR_EMAIL: email,
      GIT_COMMITTER_NAME: name,
      GIT_COMMITTER_EMAIL: email,
    }),
  });
}

/**
 * Runs git as one identity, failing on a non-zero exit.
 *
 * @param cwd - where it runs.
 * @param name - the author and committer name.
 * @param args - the subcommand and its arguments.
 * @returns stdout, trimmed.
 * @throws Error when git exits non-zero.
 */
export function gitAs(cwd: string, name: string, args: readonly string[]): string {
  const child = spawnGit(cwd, args, name);
  if (child.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${child.stderr}`);
  }
  return child.stdout.trim();
}

/**
 * Runs git as the customer, failing on a non-zero exit.
 *
 * @param cwd - where it runs.
 * @param args - the subcommand and its arguments.
 * @returns stdout, trimmed.
 */
export function git(cwd: string, args: readonly string[]): string {
  return gitAs(cwd, customerAuthor, args);
}

/**
 * Commits everything in a clone as the customer, an empty commit when nothing changed.
 *
 * @param cwd - the clone.
 * @param message - the commit message.
 */
export function commitAll(cwd: string, message: string): void {
  git(cwd, ['add', '--all']);
  git(cwd, ['commit', '--quiet', '--allow-empty', '-m', message]);
}
