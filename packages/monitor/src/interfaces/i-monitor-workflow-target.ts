import type { IMonitorWorkflowFile } from './i-monitor-workflow-file.js';

/** The files one `init` target writes (F48, appendix §G; M16 design §7). */
export interface IMonitorWorkflowTarget {
  /**
   * `true` for a serverless runner: its templates are filled by the deploy slots and `--output` is a directory the
   * files go under. `false` for a CI provider: one workflow, and `--output` is that file's path.
   */
  isServerless: boolean;
  /** The files written, in order; one for a CI provider, several for a serverless runner. */
  files: readonly IMonitorWorkflowFile[];
}
