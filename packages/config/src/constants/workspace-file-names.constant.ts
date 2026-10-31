import { join } from 'node:path';

/** The directory a stainlex workspace file sits in; the project root is its parent. */
export const stainlexDirectoryName = '.stainlex';

/** The directory a Stainless workspace file sits in; the project root is its parent. */
export const stainlessDirectoryName = '.stainless';

/** The stainlex workspace file, relative to a directory. */
export const stainlexWorkspaceFileName = join(stainlexDirectoryName, 'workspace.json');

/** The current Stainless workspace file, relative to a directory (S14). */
export const stainlessWorkspaceFileName = join(stainlessDirectoryName, 'workspace.json');

/**
 * The workspace file's documented names in precedence order (F2): stainlex's own, then the
 * Stainless current form, then the Stainless legacy form. Each is relative to a directory.
 */
export const workspaceFileNames: readonly string[] = [
  stainlexWorkspaceFileName,
  stainlessWorkspaceFileName,
  'stainless-workspace.json',
];
