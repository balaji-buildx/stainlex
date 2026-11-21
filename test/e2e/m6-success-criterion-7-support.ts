import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { titleVersionPlaceholder } from '../../packages/release/src/constants/release-pull-request.constant.js';
import { replaceOnce } from '../support/replace-once.mjs';
import { addOptionalParameter } from '../support/spec-edits.mjs';
import { repositoryRoot } from './e2e-support.js';
import type { IC7Repositories } from './interfaces/i-c7-repositories.js';
import { git } from './m6-f38-release-support.js';

/** The API repository's name on the scripted forge, where the preview comment is posted. */
export const apiRepositoryName = 'o/r';

/** The SDK repository's name on the scripted forge: `production_repo` of the TypeScript target. */
export const sdkRepositoryName = 'acme/acme-sdk';

/** The release PR's head branch for base `main` (release workflow observed, §3). */
export const releaseHead = 'release-please--branches--main--changes--next';

/** The version the SDK is released at before the spec change. */
export const releasedVersion = '1.2.3';

/** The pull request number the spec change has on the API repository. */
export const specPullNumber = 7;

const acmeFixtureDirectory = join(repositoryRoot, 'test/fixtures/acme/m0');

/** The release-please config of the SDK: the observed fields, with `package.json` as the extra file. */
const releaseConfigText = `${JSON.stringify(
  {
    packages: { '.': {} },
    $schema: 'https://example.invalid/schema.json',
    'include-v-in-tag': true,
    'include-component-in-tag': false,
    versioning: 'prerelease',
    prerelease: true,
    'bump-minor-pre-major': true,
    'bump-patch-for-minor-pre-major': false,
    'pull-request-header': 'Automated Release PR',
    'pull-request-title-pattern': `release: ${titleVersionPlaceholder}`,
    'changelog-sections': [
      { type: 'feat', section: 'Features' },
      { type: 'fix', section: 'Bug Fixes' },
    ],
    'release-type': 'node',
    'extra-files': [{ type: 'json', path: 'package.json', jsonpath: '$.version' }],
  },
  null,
  2,
)}\n`;

/**
 * Makes the API repository: the acme fixture on `main`, its TypeScript target published to npm from
 * the SDK repository, and a `spec-change` branch that adds an optional parameter to the spec.
 *
 * @param root - the scenario's scratch directory.
 * @returns the repository's path.
 */
export function createApiRepository(root: string): string {
  const apiPath = join(root, 'api');
  cpSync(acmeFixtureDirectory, apiPath, { recursive: true });
  const configPath = join(apiPath, 'stainless.yml');
  writeFileSync(
    configPath,
    replaceOnce(
      readFileSync(configPath, 'utf8'),
      'typescript: { package_name: acme }',
      `typescript: { package_name: acme, production_repo: ${sdkRepositoryName}#main, publish: { npm: true } }`,
    ),
  );
  writeFileSync(join(apiPath, '.gitignore'), 'out/\n');
  git(apiPath, ['init', '--quiet', '--initial-branch=main']);
  git(apiPath, ['add', '--all']);
  git(apiPath, ['commit', '--quiet', '-m', 'base']);
  git(apiPath, ['checkout', '--quiet', '-b', 'spec-change']);
  const specPath = join(apiPath, 'openapi.yml');
  writeFileSync(specPath, addOptionalParameter(readFileSync(specPath, 'utf8')));
  git(apiPath, ['commit', '--quiet', '--all', '-m', 'add a note to create']);
  git(apiPath, ['checkout', '--quiet', 'main']);
  return apiPath;
}

/**
 * Makes the SDK's bare remote as a customer's repository holds it before the spec change:
 * `generated` at the first commit (the previous generation), and `main` and `next` one commit on, which adds the release files
 * and is tagged `v1.2.3`.
 *
 * @param root - the scenario's scratch directory.
 * @param baseSdkPath - the TypeScript SDK as built from the API before the spec change, which the
 *   first commit holds.
 * @returns the remote's path.
 */
export function createSdkRemote(root: string, baseSdkPath: string): string {
  const remotePath = join(root, 'remotes', `${sdkRepositoryName}.git`);
  const seedPath = join(root, 'sdk-seed');
  mkdirSync(remotePath, { recursive: true });
  mkdirSync(seedPath, { recursive: true });
  git(remotePath, ['init', '--quiet', '--bare', '--initial-branch=main']);
  git(seedPath, ['init', '--quiet', '--initial-branch=main']);
  cpSync(baseSdkPath, seedPath, { recursive: true });
  git(seedPath, ['add', '--all']);
  git(seedPath, ['commit', '--quiet', '-m', 'first']);
  git(seedPath, ['branch', 'generated']);
  writeFileSync(join(seedPath, 'release-please-config.json'), releaseConfigText);
  writeFileSync(
    join(seedPath, '.release-please-manifest.json'),
    `{\n  ".": "${releasedVersion}"\n}\n`,
  );
  writeFileSync(
    join(seedPath, 'CHANGELOG.md'),
    `# Changelog\n\n## ${releasedVersion} (2026-11-01)\n\n* the release before\n`,
  );
  git(seedPath, ['add', '--all']);
  git(seedPath, ['commit', '--quiet', '-m', `release: ${releasedVersion}`]);
  git(seedPath, ['tag', `v${releasedVersion}`]);
  git(seedPath, ['branch', 'next']);
  git(seedPath, ['remote', 'add', 'origin', remotePath]);
  git(seedPath, ['push', '--quiet', 'origin', 'main', 'generated', 'next', `v${releasedVersion}`]);
  return remotePath;
}

/**
 * Writes the `stainless.yml` the release workflow's second checkout holds: the API repository's,
 * which names the SDK repository.
 *
 * @param root - the scenario's scratch directory.
 * @param apiPath - the API repository.
 * @returns the config's path.
 */
export function copyReleaseConfig(root: string, apiPath: string): string {
  const configPath = join(root, 'config', 'stainless.yml');
  mkdirSync(join(root, 'config'), { recursive: true });
  cpSync(join(apiPath, 'stainless.yml'), configPath);
  return configPath;
}

/**
 * Merges the spec change into `main` with a merge commit, as the forge's merge button does, and
 * clones the SDK to the TypeScript output path with its branches, as a merge run starts from.
 *
 * @param repositories - the scenario's repositories.
 * @returns the merge commit.
 */
export function mergeSpecChange(repositories: IC7Repositories): string {
  const { apiPath, sdkRemotePath } = repositories;
  const message = `Merge pull request #${String(specPullNumber)}`;
  git(apiPath, ['merge', '--quiet', '--no-ff', '-m', message, 'spec-change']);
  const clonePath = join(apiPath, 'out', 'typescript');
  mkdirSync(join(apiPath, 'out'), { recursive: true });
  git(apiPath, ['clone', '--quiet', sdkRemotePath, clonePath]);
  for (const branch of ['generated', 'next']) {
    git(clonePath, ['branch', branch, `origin/${branch}`]);
  }
  return git(apiPath, ['rev-parse', 'HEAD']);
}
