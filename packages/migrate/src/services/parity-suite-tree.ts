import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';

import { readBaselineTestFiles, scratchSeedExclusions } from '@stainlex/surface';

import type { IParitySuiteTreeRequest } from '../interfaces/i-parity-suite-tree-request.js';
import type { IParityTestToolchain } from '../interfaces/i-parity-test-toolchain.js';
import type { IWireRecordingTree } from '../interfaces/i-wire-recording-tree.js';

/**
 * Lists a tree's files whose root-relative path matches a pattern, outside installed packages and
 * git's data.
 *
 * @param directory - the tree.
 * @param patterns - the patterns, matched against forward-slash paths relative to the tree.
 * @returns each matching path, sorted.
 */
async function listMatchingFiles(
  directory: string,
  patterns: readonly RegExp[],
): Promise<string[]> {
  if (patterns.length === 0) {
    return [];
  }
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .filter((path) => !path.split('/').some((part) => scratchSeedExclusions.includes(part)))
    .filter((path) => patterns.some((pattern) => pattern.test(path)))
    .sort();
}

/**
 * Runs work in a scratch copy of the new SDK with the baseline's tests and suite files laid over it:
 * the tree check 1's run and check 3's second recording execute in.
 *
 * @param request - the new SDK, the baseline, the test layout and its files, and the suite files'
 *   patterns. The new SDK's own tests and suite files are removed first, so both runs execute exactly
 *   the baseline's tests on the baseline's suite configuration (its jest config, its fixtures), and
 *   a test only the new SDK has is never reported as a request only it sent.
 * @param use - the work, given the scratch tree's path.
 * @returns what the work returns.
 * @remarks
 * The copy leaves out installed packages and git's data (`scratchSeedExclusions`), and it is removed
 * on every path. The compile check's own scratch tree cannot be reused: it runs with an empty
 * environment and is removed before it returns.
 */
export async function runInSuiteTree<T>(
  request: IParitySuiteTreeRequest,
  use: (directory: string) => Promise<T>,
): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), 'stainlex-parity-suite-'));
  try {
    await cp(request.headDirectory, directory, {
      recursive: true,
      filter: (source) => !scratchSeedExclusions.includes(basename(source)),
    });
    const ownTests = await readBaselineTestFiles(directory, request.layout);
    const ownSuiteFiles = await listMatchingFiles(directory, request.suiteFilePatterns);
    await Promise.all(
      [...ownTests.map(({ path }) => path), ...ownSuiteFiles].map((path) =>
        rm(join(directory, path), { force: true }),
      ),
    );
    const suiteFiles = await listMatchingFiles(
      request.baselineDirectory,
      request.suiteFilePatterns,
    );
    const baselineSuiteFiles = await Promise.all(
      suiteFiles.map(async (path) => ({
        path,
        bytes: await readFile(join(request.baselineDirectory, path)),
      })),
    );
    for (const file of [...request.testFiles, ...baselineSuiteFiles]) {
      await mkdir(dirname(join(directory, file.path)), { recursive: true });
      await writeFile(join(directory, file.path), file.bytes);
    }
    return await use(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/**
 * Runs work on SDK trees, each first installed with the baseline's test toolchain when one is given:
 * a suite that runs on installed packages (TypeScript's jest) runs in those installed copies.
 *
 * @param testToolchain - installs the baseline's test toolchain per tree, or `null` to use each tree
 *   as it is (Python, Go).
 * @param trees - the trees, in order, each with its own variables.
 * @param use - the work, given the trees to run in, in the same order.
 * @returns what the work returns.
 * @remarks Each tree is installed in turn; every installed copy is removed on every path.
 */
export async function runInInstalledTrees<T>(
  testToolchain: IParityTestToolchain | null,
  trees: readonly IWireRecordingTree[],
  use: (installedTrees: readonly IWireRecordingTree[]) => Promise<T>,
): Promise<T> {
  if (testToolchain === null) {
    return use(trees);
  }
  const installedTrees: IWireRecordingTree[] = [];
  try {
    for (const tree of trees) {
      const directory = await testToolchain.installTree(tree.directory);
      installedTrees.push({ ...tree, directory });
    }
    return await use(installedTrees);
  } finally {
    await Promise.all(
      installedTrees.map(({ directory }) => rm(directory, { recursive: true, force: true })),
    );
  }
}
