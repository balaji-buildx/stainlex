import type { IWorkspaceTargetFile } from './i-workspace-target-file.js';

/**
 * The keys stainlex reads from `.stainless/workspace.json` or `stainless-workspace.json` (S14).
 *
 * @remarks
 * Keys keep the file's snake_case spelling. Every path is relative to the workspace file.
 */
export interface IWorkspaceFile {
  /** A Stainless cloud project name. Parsed and ignored, because stainlex has no projects (P8). */
  project?: string;
  /** The OpenAPI spec. */
  openapi_spec?: string;
  /** The config file. */
  stainless_config?: string;
  /** Per-target settings, keyed by target name. */
  targets?: Record<string, IWorkspaceTargetFile>;
}
