import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { IStainlessRepoOptions } from './interfaces/i-stainless-repo-options.js';
import type { IStainlessRepository } from './interfaces/i-stainless-repository.js';
import { stainlessLayoutFiles } from './stainless-layout-files.mjs';

/** The options a caller does not name: a complete, adoptable export of a linked production repo. */
export const defaultStainlessRepoOptions: IStainlessRepoOptions = {
  botName: 'codegen-bot',
  botEmail: 'codegen-bot@example.invalid',
  integratedBranch: 'next',
  hasGeneratedBranch: true,
  generatedCommitCount: 3,
  unintegratedCommitCount: 0,
  manifestVersion: '1.2.0',
  releaseTag: 'v1.2.0',
  hasApiReference: true,
  hasTestsDirectory: true,
  layout: null,
  extraBranches: [],
};

/**
 * The integrated branch's `release-please-config.json`: every field the release package requires,
 * with the values release workflow observed §2 records, and no `extra-files`. `release-type` is
 * `node` because the generated files are TypeScript.
 */
const releasePleaseConfig = {
  packages: { '.': {} },
  $schema:
    'https://raw.githubusercontent.com/stainless-api/release-please/main/schemas/config.json',
  'include-v-in-tag': true,
  'include-component-in-tag': false,
  versioning: 'prerelease',
  prerelease: true,
  'bump-minor-pre-major': true,
  'bump-patch-for-minor-pre-major': false,
  'pull-request-header': 'Automated Release PR',
  'pull-request-title-pattern': `release: $${'{version}'}`,
  'changelog-sections': [{ type: 'feat', section: 'Features' }],
  'release-type': 'node',
  'extra-files': [],
};

/** The author and committer of every commit that is not the bot's: the customer's side. */
const customerIdentity: Readonly<Record<string, string>> = {
  GIT_AUTHOR_NAME: 'customer',
  GIT_AUTHOR_EMAIL: 'customer@example.invalid',
  GIT_COMMITTER_NAME: 'customer',
  GIT_COMMITTER_EMAIL: 'customer@example.invalid',
};

/**
 * Git by absolute path, so a child gets an environment holding only what each call sets: nothing a
 * git hook exported (`GIT_DIR` under the pre-push `pnpm check`) can point it at stainlex's own
 * repository.
 */
const gitExecutable = join(
  spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout.trim(),
  'git',
);

/** The settings that keep a setup command deterministic: line endings kept, no rerere, no gc. */
const deterministicSettings: readonly string[] = [
  '-c',
  'core.autocrlf=false',
  '-c',
  'rerere.enabled=false',
  '-c',
  'gc.auto=0',
];

/**
 * Runs one setup git command, isolated.
 *
 * @param cwd - where it runs.
 * @param gitArguments - the subcommand and its arguments.
 * @param identity - the author and committer variables.
 * @returns what it printed on stdout, trimmed.
 */
function git(
  cwd: string,
  gitArguments: readonly string[],
  identity: Readonly<Record<string, string>>,
): string {
  const child = spawnSync(gitExecutable, [...deterministicSettings, ...gitArguments], {
    cwd,
    env: { ...identity },
    encoding: 'utf8',
  });
  if (child.status !== 0) {
    throw new Error(`git ${gitArguments.join(' ')} failed: ${child.stderr}`);
  }
  return child.stdout.trim();
}

/**
 * Writes files, stages everything and commits.
 *
 * @param cwd - the working clone.
 * @param files - each file's path and content.
 * @param message - the commit message.
 * @param identity - who commits.
 * @returns the new commit.
 */
function commit(
  cwd: string,
  files: ReadonlyArray<readonly [string, string]>,
  message: string,
  identity: Readonly<Record<string, string>>,
): string {
  for (const [path, content] of files) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), content);
  }
  git(cwd, ['add', '--all'], identity);
  git(cwd, ['commit', '--quiet', '-m', message], identity);
  return git(cwd, ['rev-parse', 'HEAD'], identity);
}

/**
 * The files one generated commit writes: the root adds the surface files, each later one edits the
 * client, so a later pick never conflicts with custom code.
 *
 * @param index - the commit's position, the root being 0.
 * @param options - what the repository holds.
 * @returns each file's path and content.
 */
function generatedFiles(
  index: number,
  options: IStainlessRepoOptions,
): ReadonlyArray<readonly [string, string]> {
  const client: readonly [string, string] = [
    'src/client.ts',
    `export const revision = ${String(index)};\n`,
  ];
  if (index > 0) {
    return [client];
  }
  const layoutFiles =
    options.layout === null ? [] : stainlessLayoutFiles[options.layout].generatedFiles;
  const surface: Array<readonly [string, string]> = [
    client,
    ['README.md', '# SDK\n'],
    ...layoutFiles,
  ];
  if (options.hasApiReference) {
    surface.push(['api.md', '# API\n']);
  }
  if (options.hasTestsDirectory) {
    surface.push(['tests/client.test.ts', 'export {};\n']);
  }
  return surface;
}

/**
 * Commits what a customer adds on top of the generated code: custom code, then the release files.
 *
 * @param workingPath - the working clone, on the integrated branch.
 * @param options - what the repository holds.
 */
function commitCustomerWork(workingPath: string, options: IStainlessRepoOptions): void {
  commit(
    workingPath,
    [['custom/notes.ts', 'export const note = 1;\n']],
    'feat: custom code',
    customerIdentity,
  );
  if (options.layout !== null) {
    const { customerFiles } = stainlessLayoutFiles[options.layout];
    if (customerFiles.length > 0) {
      commit(workingPath, customerFiles, 'ci: customer workspace files', customerIdentity);
    }
  }
  if (options.manifestVersion !== null) {
    const manifest = { '.': options.manifestVersion };
    commit(
      workingPath,
      [
        ['.release-please-manifest.json', `${JSON.stringify(manifest, null, 2)}\n`],
        ['release-please-config.json', `${JSON.stringify(releasePleaseConfig, null, 2)}\n`],
      ],
      `release: ${options.manifestVersion}`,
      customerIdentity,
    );
  }
  if (options.releaseTag !== null) {
    git(
      workingPath,
      ['tag', '--annotate', options.releaseTag, '-m', options.releaseTag],
      customerIdentity,
    );
  }
}

/**
 * Writes the bot's `generated` branch.
 *
 * @param workingPath - the new repository's directory.
 * @param options - what the repository holds.
 * @returns the commits, root first.
 */
function writeGeneratedBranch(
  workingPath: string,
  options: IStainlessRepoOptions,
): readonly string[] {
  const botIdentity: Readonly<Record<string, string>> = {
    GIT_AUTHOR_NAME: options.botName,
    GIT_AUTHOR_EMAIL: options.botEmail,
    GIT_COMMITTER_NAME: options.botName,
    GIT_COMMITTER_EMAIL: options.botEmail,
  };
  git(workingPath, ['init', '--quiet', '--initial-branch=generated'], botIdentity);
  return Array.from({ length: options.generatedCommitCount }, (_, index) =>
    commit(
      workingPath,
      generatedFiles(index, options),
      `chore: update generated SDK ${String(index)}`,
      botIdentity,
    ),
  );
}

/**
 * Writes the integrated branch: the root's change repeated, the other integrated commits
 * cherry-picked, then the customer's work.
 *
 * @param workingPath - the repository's directory.
 * @param options - what the repository holds.
 * @param generatedCommits - the `generated` commits, root first.
 * @returns the integrated tip.
 */
function writeIntegratedBranch(
  workingPath: string,
  options: IStainlessRepoOptions,
  generatedCommits: readonly string[],
): string {
  const [rootCommit = ''] = generatedCommits;
  const integratedCount = generatedCommits.length - options.unintegratedCommitCount;
  git(workingPath, ['checkout', '--quiet', '--orphan', options.integratedBranch], customerIdentity);
  git(workingPath, ['rm', '-r', '-f', '--quiet', '.'], customerIdentity);
  git(workingPath, ['checkout', rootCommit, '--', '.'], customerIdentity);
  git(workingPath, ['commit', '--quiet', '-m', 'chore: update generated SDK 0'], customerIdentity);
  for (const generatedCommit of generatedCommits.slice(1, integratedCount)) {
    git(workingPath, ['cherry-pick', generatedCommit], customerIdentity);
  }
  commitCustomerWork(workingPath, options);
  return git(workingPath, ['rev-parse', 'HEAD'], customerIdentity);
}

/**
 * Builds a local repository shaped like an exported Stainless SDK repository: a bot-authored
 * `generated` branch, an integrated branch holding the same commits cherry-picked with custom code
 * and release files on top, a tag, and a mirror of it all.
 *
 * @param parentDirectory - an existing directory the repository is created in.
 * @param name - the repository's directory name under it; the mirror is `<name>.git`.
 * @param overrides - the options to vary from {@link defaultStainlessRepoOptions}.
 * @returns the working clone, its mirror and the two tips.
 * @remarks
 * The integrated branch's first commit repeats the root's change and each later pick applies
 * cleanly, so `git cherry <integrated> generated` marks exactly the newest
 * `unintegratedCommitCount` commits `+`. Tests only: the bot's identity is a parameter and no
 * hosted service name appears.
 */
export function buildStainlessRepository(
  parentDirectory: string,
  name: string,
  overrides: Partial<IStainlessRepoOptions> = {},
): IStainlessRepository {
  const merged: IStainlessRepoOptions = { ...defaultStainlessRepoOptions, ...overrides };
  const layoutBranch =
    merged.layout === null ? null : stainlessLayoutFiles[merged.layout].integratedBranch;
  const options: IStainlessRepoOptions = {
    ...merged,
    integratedBranch: layoutBranch ?? merged.integratedBranch,
  };
  const workingPath = join(parentDirectory, name);
  mkdirSync(workingPath);
  const generatedCommits = writeGeneratedBranch(workingPath, options);
  const integratedTip = writeIntegratedBranch(workingPath, options, generatedCommits);
  for (const branch of options.extraBranches) {
    git(workingPath, ['branch', branch, integratedTip], customerIdentity);
  }
  if (!options.hasGeneratedBranch) {
    git(workingPath, ['branch', '-D', 'generated'], customerIdentity);
  }
  const mirrorPath = join(parentDirectory, `${name}.git`);
  git(parentDirectory, ['clone', '--quiet', '--mirror', workingPath, mirrorPath], customerIdentity);
  return {
    workingPath,
    mirrorPath,
    generatedTip: options.hasGeneratedBranch ? (generatedCommits.at(-1) ?? null) : null,
    integratedTip,
  };
}
