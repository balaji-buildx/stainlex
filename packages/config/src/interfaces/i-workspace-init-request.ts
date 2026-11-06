import type { ITargetOutputPath } from './i-target-output-path.js';

/**
 * What `workspace init` is asked to write (F2, F42).
 *
 * @remarks
 * Every relative path is relative to `directory`; an absolute one is kept. The written file holds
 * each path relative to itself, as S14 requires (ruling G31).
 */
export interface IWorkspaceInitRequest {
  /** Where `.stainless/workspace.json` is written: the current directory. */
  directory: string;
  /**
   * The `--spec` paths. A workspace file names one spec, so more than one is refused. Empty to
   * use F2's fallback, `openapi.yml` or `openapi.json` in `directory`, or to write no
   * `openapi_spec` when neither exists.
   */
  specPaths: readonly string[];
  /** The `--config` path, or `null` to use F2's fallback config file in `directory`. */
  configPath: string | null;
  /**
   * The `--output-path` entries, in the order given. Each `outputPath` here may be relative to
   * `directory`. Empty to write no `targets` (D36: no default is invented).
   */
  targetOutputPaths: readonly ITargetOutputPath[];
}
