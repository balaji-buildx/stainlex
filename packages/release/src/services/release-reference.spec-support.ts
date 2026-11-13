import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { IJsonExtraFile } from '../interfaces/i-release-extra-file.js';

/** One pinned Stainless SDK's release files, as `reference.json` pins them. */
export interface IReferenceReleaseFiles {
  readonly fixture: string;
  readonly releaseType: string;
  readonly extraFiles: ReadonlyArray<string | IJsonExtraFile>;
  readonly configTrailingNewline: boolean;
  readonly manifestVersion: string;
  readonly manifestTrailingNewline: boolean;
}

/** One file `reference.json` pins. */
interface IPinnedReferenceFile {
  readonly path: string;
  readonly sha256: string;
}

/** The `tests` section of a `reference.json`. */
interface IReferenceTests {
  readonly files: readonly IPinnedReferenceFile[];
}

/** The pinned `reference.json` shape this support reads. */
interface IReferenceManifest {
  readonly tests: IReferenceTests;
}

/** The placeholder of the observed title pattern, built so no string literal holds it. */
const versionPlaceholder = `$${'{version}'}`;

const mcpServerPackage: IJsonExtraFile = {
  type: 'json',
  path: 'packages/mcp-server/package.json',
  jsonpath: '$.version',
};

/** knock-go: a Go SDK whose manifest has a trailing newline. */
export const knockGoReleaseFiles: IReferenceReleaseFiles = {
  fixture: 'knock-go-1.5.0',
  releaseType: 'go',
  extraFiles: ['internal/version.go', 'README.md'],
  configTrailingNewline: false,
  manifestVersion: '1.5.0',
  manifestTrailingNewline: true,
};

/** isaacus-typescript: the SDK with the object `extra-files` entry, and a newline after its config. */
export const isaacusTypescriptReleaseFiles: IReferenceReleaseFiles = {
  fixture: 'isaacus-typescript-3c85fd30',
  releaseType: 'node',
  extraFiles: ['src/version.ts', 'README.md', 'packages/mcp-server/yarn.lock', mcpServerPackage],
  configTrailingNewline: true,
  manifestVersion: '0.17.0',
  manifestTrailingNewline: true,
};

/**
 * The release files of the pinned SDKs whose `release-please-config.json` and manifest this task
 * can reproduce byte for byte (release workflow observed, §2). The cache holds no release files, so
 * the specs rebuild each file from the observed fields and check its SHA-256 against the one
 * `test/reference/<fixture>/reference.json` pins: a match proves the text is the real file.
 */
export const referenceReleaseFiles: readonly IReferenceReleaseFiles[] = [
  knockGoReleaseFiles,
  {
    fixture: 'hypeman-go-0.21.0',
    releaseType: 'go',
    extraFiles: ['internal/version.go', 'README.md'],
    configTrailingNewline: false,
    manifestVersion: '0.21.0',
    manifestTrailingNewline: false,
  },
  {
    fixture: 'anthropic-sdk-go-1.31.0',
    releaseType: 'go',
    extraFiles: ['internal/version.go', 'README.md', '.github/workflows/create-releases.yml'],
    configTrailingNewline: false,
    manifestVersion: '1.31.0',
    manifestTrailingNewline: true,
  },
  {
    fixture: 'anthropic-sdk-python-0.90.0',
    releaseType: 'python',
    extraFiles: ['src/anthropic/_version.py'],
    configTrailingNewline: false,
    manifestVersion: '0.90.0',
    manifestTrailingNewline: false,
  },
  {
    fixture: 'isaacus-python-12b6674c',
    releaseType: 'python',
    extraFiles: ['src/isaacus/_version.py'],
    configTrailingNewline: false,
    manifestVersion: '0.16.0',
    manifestTrailingNewline: false,
  },
  isaacusTypescriptReleaseFiles,
];

const changelogSections: ReadonlyArray<readonly [string, string]> = [
  ['feat', 'Features'],
  ['fix', 'Bug Fixes'],
  ['perf', 'Performance Improvements'],
  ['revert', 'Reverts'],
  ['chore', 'Chores'],
  ['docs', 'Documentation'],
  ['style', 'Styles'],
  ['refactor', 'Refactors'],
  ['test', 'Tests'],
  ['build', 'Build System'],
  ['ci', 'Continuous Integration'],
];

/**
 * Builds a pinned SDK's `release-please-config.json` from the fields the observed page records.
 *
 * @param files - the SDK.
 * @returns the file's text.
 */
export const buildReferenceConfigText = (files: IReferenceReleaseFiles): string =>
  `${JSON.stringify(
    {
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
      'pull-request-title-pattern': `release: ${versionPlaceholder}`,
      'changelog-sections': changelogSections.map(([type, section]) =>
        type === 'test' || type === 'ci' ? { type, section, hidden: true } : { type, section },
      ),
      'release-type': files.releaseType,
      'extra-files': files.extraFiles,
    },
    null,
    2,
  )}${files.configTrailingNewline ? '\n' : ''}`;

/**
 * Builds a pinned SDK's `.release-please-manifest.json`.
 *
 * @param files - the SDK.
 * @returns the file's text.
 */
export const buildReferenceManifestText = (files: IReferenceReleaseFiles): string =>
  `{\n  ".": "${files.manifestVersion}"\n}${files.manifestTrailingNewline ? '\n' : ''}`;

/**
 * Reads the SHA-256 `reference.json` pins for one of a fixture's files.
 *
 * @param fixture - the fixture's directory under `test/reference`.
 * @param path - the file's path inside the SDK.
 * @returns the hash, hex.
 */
export const readPinnedHash = (fixture: string, path: string): string => {
  const text = readFileSync(
    fileURLToPath(new URL(`../../../../test/reference/${fixture}/reference.json`, import.meta.url)),
    'utf8',
  );
  const reference = JSON.parse(text) as IReferenceManifest;
  const pinned = reference.tests.files.find((file) => file.path === path);
  if (pinned === undefined) {
    throw new Error(`${fixture} pins no ${path}`);
  }
  return pinned.sha256;
};

/**
 * Hashes text the way `reference.json` does.
 *
 * @param text - the file's text.
 * @returns the SHA-256, hex.
 */
export const hashText = (text: string): string => createHash('sha256').update(text).digest('hex');
