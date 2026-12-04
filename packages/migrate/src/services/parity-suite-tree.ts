import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import {
  type IBaselineTestLayout,
  type IScratchFile,
  readBaselineTestFiles,
  scratchSeedExclusions,
} from '@stainlex/surface';

import type { IParityTestToolchain } from '../interfaces/i-parity-test-toolchain.js';
import type { IWireRecordingTree } from '../interfaces/i-wire-recording-tree.js';

/**
 * Runs work in a scratch copy of the new SDK with the baseline's tests laid over it: the tree check
 * 1's run and check 3's second recording execute in.
 *
 * @param headDirectory - the new SDK's root directory. It is only read.
 * @param layout - the target's test layout: the new SDK's own files under it are removed first, so
 *   both runs execute exactly the baseline's tests and a test only the new SDK has is never reported
 *   as a request only it sent.
 * @param files - the baseline's test files, with paths relative to the SDK's root.
 * @param use - the work, given the scratch tree's path.
 * @returns what the work returns.
 * @remarks
 * The copy leaves out installed packages and git's data (`scratchSeedExclusions`), and it is removed
 * on every path. The compile check's own scratch tree cannot be reused: it runs with an empty
 * environment and is removed before it returns.
 */
export async function runInSuiteTree<T>(
  headDirectory: string,
  layout: IBaselineTestLayout,
  files: readonly IScratchFile[],
  use: (directory: string) => Promise<T>,
): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), 'stainlex-parity-suite-'));
  try {
    await cp(headDirectory, directory, {
      recursive: true,
      filter: (source) => !scratchSeedExclusions.includes(basename(source)),
    });
    const ownTests = await readBaselineTestFiles(directory, layout);
    await Promise.all(ownTests.map((file) => rm(join(directory, file.path))));
    for (const file of files) {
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
