import type { IWorkspaceTargetFile } from './i-workspace-target-file.js';

/**
 * The keys stainlex reads from `.stainlex/workspace.json`, `.stainless/workspace.json` or `stainless-workspace.json` (S14).
 *
 * @remarks
 * Keys keep the file's snake_case spelling. Every path is relative to the workspace file.
 */
export interface IWorkspaceFile {
  /** A Stainless cloud project name. Never used, because stainlex has no projects (P8); its presence is a Note. */
  project?: string;
  /** The OpenAPI spec. */
  openapi_spec?: string;
  /** The config file. */
  stainless_config?: string;
  /** The generator version to pin. Read only from `.stainlex/workspace.json`. */
  generator_version?: string;
  /** Per-target settings, keyed by target name. */
  targets?: Record<string, IWorkspaceTargetFile>;
}
