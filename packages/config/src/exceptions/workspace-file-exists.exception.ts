import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `workspace init` finds a workspace file already in the directory it would write to.
 *
 * @remarks
 * Exit `2`, invalid usage: `workspace init` never overwrites (F42), so the existing file is left
 * byte for byte as it was. Any of the three names counts (`.stainlex/workspace.json`,
 * `.stainless/workspace.json`, `stainless-workspace.json`), because a second file beside it would
 * shadow it or be shadowed by it.
 */
export class WorkspaceFileExistsException extends DomainException {
  readonly code = 'workspaceFileExists';

  readonly exitCode = 2;

  /**
   * @param existingPath - the workspace file found, absolute and POSIX.
   */
  constructor(readonly existingPath: string) {
    super(
      `A workspace file already exists at ${existingPath}, and workspace init never overwrites one. Edit it, or delete it and run workspace init again.`,
      [existingPath],
    );
  }
}
