import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

import type { IBaselineTestLayout } from '../interfaces/i-baseline-test-layout.js';
import type { IScratchFile } from '../interfaces/i-scratch-file.js';
import { compareOrdinal } from './surface-type-text.js';

/**
 * Writes a path with forward slashes.
 *
 * @param path - a path from any platform.
 * @returns the same path with `/` separators.
 */
export function toForwardSlashes(path: string): string {
  return path.replaceAll('\\', '/');
}

/**
 * Tells whether a repository path lies under one of a layout's paths.
 *
 * @param path - a repository path with forward slashes.
 * @param layout - the layout.
 * @returns `true` when it is one of `directories` or below one.
 */
function isUnderLayout(path: string, layout: IBaselineTestLayout): boolean {
  return layout.directories.some(
    (directory) => directory === '.' || path === directory || path.startsWith(`${directory}/`),
  );
}

/**
 * Reads the test files of a layout from a directory holding a baseline's tree.
 *
 * @param baselineDirectory - the directory the baseline revision was written to.
 * @param layout - where the tests are and which files are tests.
 * @returns the files, sorted by path, with their bytes.
 */
export async function readBaselineTestFiles(
  baselineDirectory: string,
  layout: IBaselineTestLayout,
): Promise<IScratchFile[]> {
  const entries = await readdir(baselineDirectory, { recursive: true, withFileTypes: true });
  const paths = entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      toForwardSlashes(relative(baselineDirectory, join(entry.parentPath, entry.name))),
    )
    .filter((path) => isUnderLayout(path, layout) && layout.filePattern.test(path))
    .sort(compareOrdinal);
  return Promise.all(
    paths.map(async (path) => ({ path, bytes: await readFile(join(baselineDirectory, path)) })),
  );
}

/**
 * Makes a path a check tool printed relative to the directory the tool ran in.
 *
 * @param printedPath - a path as the tool printed it, relative or absolute.
 * @param scratchDirectory - the directory the tool ran in.
 * @returns the path relative to it, with forward slashes; a path outside it is returned as printed.
 */
export function toScratchRelativePath(printedPath: string, scratchDirectory: string): string {
  // A Windows drive letter is read in upper case: pyright prints `c:\…` for `C:\…` (M7 parity round 1).
  const toComparable = (path: string): string =>
    toForwardSlashes(path).replace(/^[a-z]:/, (drive) => drive.toUpperCase());
  const prefix = `${toComparable(scratchDirectory).replace(/\/$/, '')}/`;
  const path = toComparable(printedPath);
  return path.startsWith(prefix) ? path.slice(prefix.length) : toForwardSlashes(printedPath);
}
