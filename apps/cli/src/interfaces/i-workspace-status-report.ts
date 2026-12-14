import type { ITargetOutputPath } from '@stainlex/config';
import type { IDiagnostic } from '@stainlex/diagnostics';

/**
 * What `workspace status --format json` prints, and `workspace init --format json` for the file it
 * wrote: the workspace discovery finds (F42).
 *
 * @remarks
 * A document of its own, not the run result: no pipeline stage ran, so there are no targets
 * written and no `--fail-on` verdict. Keys are written in this order. Every path is relative to the workspace root,
 * POSIX-separated. Its schema is `workspaceStatusSchema`.
 */
export interface IWorkspaceStatusReport {
  /** `cliResultSchemaVersion`: the document is one of the results `stainlex schema --result` publishes. */
  schemaVersion: number;
  /** The workspace file, or `null` when discovery fell back to the current directory. */
  workspaceFile: string | null;
  /** The config file. */
  config: string;
  /** The specs, in order. Empty when none was named or found. */
  specs: readonly string[];
  /** Each target's output path, in the workspace file's order. */
  targets: readonly ITargetOutputPath[];
  /** The pinned `generator_version`, or `null`. */
  generatorVersion: string | null;
  /** Discovery's findings about the workspace in F4's shape (M66); always empty for `workspace init`. */
  diagnostics: readonly IDiagnostic[];
}
