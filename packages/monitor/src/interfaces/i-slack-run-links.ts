import type { IRedactionSet } from './i-redaction-set.js';

/**
 * What the run knows about itself that the run report does not carry, for the Slack message to show (F48, design §6,
 * the 2026-12-11 card layout and report-file notes). `monitor run` (task 941) fills it; the renderer only reads it.
 */
export interface ISlackRunLinks {
  /** The CI run's URL, where the report artifact is listed; `null` in the daemon and outside CI. */
  viewRunUrl: string | null;
  /** The URL a check file's repo path is appended to, such as `https://host/org/repo/blob/main`; `null` when unknown. */
  editCheckBaseUrl: string | null;
  /**
   * Each check result's `file` to its path from the repository root, `/`-separated with no `./`; a check outside the
   * repository has no entry and so no Edit check link (task 941 fix round 1).
   */
  editCheckPaths: ReadonlyMap<string, string>;
  /** Where the report file was saved, named in the message when there is no `viewRunUrl`; `null` when none was written. */
  reportPath: string | null;
  /** The runner's name: `GitHub Actions`, `GitLab CI` or the daemon's host label. */
  runnerLabel: string;
  /** The environment the run used; `null` when it used none. */
  environmentName: string | null;
  /** The secrets removed from the body, last of all. */
  redactionSet: IRedactionSet;
}
