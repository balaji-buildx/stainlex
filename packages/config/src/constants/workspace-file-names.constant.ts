import { join } from 'node:path';

/**
 * The directory a stainlex workspace file sits in; the project root is its parent.
 *
 * @remarks
 * Shared by the reader's search and its project-root and `generator_version` checks, so the name is
 * written once.
 */
export const stainlexDirectoryName = '.stainlex';

/**
 * The directory a Stainless workspace file sits in; the project root is its parent.
 *
 * @remarks
 * Stainless's own spelling (S14); stainlex reads it for compatibility.
 */
export const stainlessDirectoryName = '.stainless';

/**
 * The stainlex workspace file, relative to a directory.
 *
 * @remarks
 * Uses the operating system's separator, because it is joined to real directories.
 */
export const stainlexWorkspaceFileName = join(stainlexDirectoryName, 'workspace.json');

/**
 * The current Stainless workspace file, relative to a directory (S14).
 *
 * @remarks
 * Uses the operating system's separator, because it is joined to real directories.
 */
export const stainlessWorkspaceFileName = join(stainlessDirectoryName, 'workspace.json');

/**
 * The workspace file's documented names in precedence order (F2): stainlex's own, then the
 * Stainless current form, then the Stainless legacy form. Each is relative to a directory.
 *
 * @remarks
 * Order is precedence: of two files in one directory the earlier wins, and only the stainlex file
 * shadowing the Stainless current form is reported.
 */
export const workspaceFileNames: readonly string[] = [
  stainlexWorkspaceFileName,
  stainlessWorkspaceFileName,
  'stainless-workspace.json',
];
