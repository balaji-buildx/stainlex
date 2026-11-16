import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import {
  ChildProcessService,
  childProcessKillGraceMs,
  EnvService,
  type IChildProcessOutcome,
  type IChildProcessRequest,
} from '@stainlex/core';
import type { IProcessRunner } from '@stainlex/writer-kit';
import { expect } from 'vitest';

import { repositoryRoot, runJson } from './e2e-support.js';
import type { IF37Build } from './interfaces/i-f37-build.js';

/**
 * What the F37 suites share (M6b task 570): the SDK builds every scenario commits, git run in an
 * isolated environment, a record of every git command stainlex ran, and the force-push literal scan.
 */

/** The acme fixture every build starts from. */
const acmeFixture = join(repositoryRoot, 'test/fixtures/acme/m0');

/** The ten spec variants and the config variant (`test/fixtures/repo/spec-variants`). */
const variantsDirectory = join(repositoryRoot, 'test/fixtures/repo/spec-variants');

/** The fixed identity every setup or human commit gets. */
const humanIdentity: Readonly<Record<string, string>> = {
  GIT_AUTHOR_NAME: 'f37 human',
  GIT_AUTHOR_EMAIL: 'human@example.invalid',
  GIT_COMMITTER_NAME: 'f37 human',
  GIT_COMMITTER_EMAIL: 'human@example.invalid',
};

/** The isolated environment every setup git command runs in: no `GIT_DIR` a hook exported. */
const isolatedGitEnvironment = new EnvService().resolveIsolatedEnvironment(humanIdentity);

/**
 * Runs one setup or human git command, isolated, with `core.autocrlf=false`.
 *
 * @param cwd - where it runs.
 * @param args - the subcommand and its arguments.
 * @param isFailureExpected - when `true` a non-zero exit is allowed (a merge that conflicts).
 * @returns what it printed on stdout, trimmed.
 */
export function runGit(cwd: string, args: readonly string[], isFailureExpected = false): string {
  const child = spawnSync('git', ['-c', 'core.autocrlf=false', ...args], {
    cwd,
    encoding: 'utf8',
    env: isolatedGitEnvironment,
  });
  if (!isFailureExpected) {
    expect(child.status, `git ${args.join(' ')}: ${child.stderr}`).toBe(0);
  }
  return child.stdout.trim();
}

/**
 * Records every child stainlex's repo services start, then runs it through core's production runner,
 * so acceptance 5 can read the arguments of every push the scenarios made.
 */
export class RecordingGitRunner implements IProcessRunner {
  /** Every request, in the order it ran. */
  readonly requests: IChildProcessRequest[] = [];

  /** Core's one spawn path. */
  private readonly runner = new ChildProcessService(new EnvService(), childProcessKillGraceMs);

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    return this.runner.run(request);
  }

  /**
   * Lists the arguments of every `git push` recorded.
   *
   * @returns each push's arguments after the `-c` options.
   */
  listPushArguments(): ReadonlyArray<readonly string[]> {
    return this.requests
      .map(({ args }) => args.slice(args.indexOf('push')))
      .filter((args) => args[0] === 'push');
  }
}

/** The one recorder every F37 scenario in a run shares. */
export const recordedGit = new RecordingGitRunner();

/**
 * Hashes text the way `.stats.yml` does (D24).
 *
 * @param text - the spec or the config.
 * @returns its MD5, as hex.
 */
function hashText(text: string): string {
  return createHash('md5').update(text).digest('hex');
}

/**
 * Builds the acme TypeScript SDK from one spec variant with the built CLI (`stainlex build
 * --skip-tests`), into its own workspace.
 *
 * @param scratchRoot - the suite's scratch directory.
 * @param variant - `00` for the acme spec as it is, `01` to `10` for `openapi-<variant>.yml`, or
 *   `health` for the acme spec with `stainless-health.yml`, which also binds `get /internal/health`.
 * @returns the output tree and the hashes its generated commit records.
 */
export async function buildSpecVariant(scratchRoot: string, variant: string): Promise<IF37Build> {
  const workspace = join(scratchRoot, 'builds', variant);
  mkdirSync(join(workspace, '.stainless'), { recursive: true });
  cpSync(acmeFixture, workspace, { recursive: true });
  const isSpecVariant = /^\d+$/.test(variant) && variant !== '00';
  if (isSpecVariant) {
    cpSync(join(variantsDirectory, `openapi-${variant}.yml`), join(workspace, 'openapi.yml'));
  }
  if (variant === 'health') {
    cpSync(join(variantsDirectory, 'stainless-health.yml'), join(workspace, 'stainless.yml'));
  }
  writeFileSync(
    join(workspace, '.stainless/workspace.json'),
    JSON.stringify({ targets: { typescript: { output_path: '../out/typescript' } } }),
  );
  const { result } = await runJson(workspace, ['build', '--skip-tests']);
  expect(result.error, `the ${variant} build`).toBeNull();
  expect(result.writtenTargets).toHaveLength(1);
  return {
    tree: join(workspace, 'out/typescript'),
    specHash: hashText(readFileSync(join(workspace, 'openapi.yml'), 'utf8')),
    configHash: hashText(readFileSync(join(workspace, 'stainless.yml'), 'utf8')),
  };
}

/**
 * Removes the comments that start a line from TypeScript source, so a literal is never matched
 * inside documentation. A `/*` inside a string (such as `'+refs/*:refs/*'`) never starts one.
 *
 * @param source - the file's text.
 * @returns the text with block and line comments blanked.
 */
function stripComments(source: string): string {
  return source.replace(/^\s*\/\*[\s\S]*?\*\//gmu, '').replace(/^\s*\/\/.*$/gmu, '');
}

/**
 * Lists every production source file of a directory, recursively, specs and spec support left out.
 *
 * @param directory - the directory.
 * @returns each `.ts` file's path.
 */
function listProductionSources(directory: string): readonly string[] {
  return readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
    .filter((entry) => !/\.(?:spec|spec-support|fuzz\.spec)\.ts$/u.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

/**
 * Finds every string or template literal in `packages/repo/src`'s production code that holds
 * `--force` or `+refs/` (F37 acceptance 5).
 *
 * @returns each as `<repo-relative path>: <literal>`, in path order.
 */
export function listForceLiterals(): readonly string[] {
  const sourceRoot = join(repositoryRoot, 'packages/repo/src');
  return listProductionSources(sourceRoot)
    .flatMap((path) =>
      (stripComments(readFileSync(path, 'utf8')).match(/'[^'\n]*'|`[^`\n]*`|"[^"\n]*"/gu) ?? [])
        .filter((literal) => literal.includes('--force') || literal.includes('+refs/'))
        .map((literal) => `${relative(repositoryRoot, path).replaceAll('\\', '/')}: ${literal}`),
    )
    .sort();
}
