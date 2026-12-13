/**
 * Copies the given workspace paths into `<outDirectory>/tree/`, keeping each path's repository-relative
 * layout.
 */
export function copyWorkspaceAssets(
  repositoryRoot: string,
  outDirectory: string,
  workspacePaths: readonly string[],
): Promise<void>;
