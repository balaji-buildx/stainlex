import type { MonitorBundleTarget } from '../enums/monitor-bundle-target.enum.js';

/**
 * What a bundle holds (F48, M16 design §6 step 7): written to `bundle-summary.json` and printed. Members are in sorted
 * order, the order the file is written in.
 */
export interface IMonitorBundleSummary {
  /** The checks bundled. */
  checks: number;
  /** The monitor files carried: every check file, and `environments.yml` when there is one. */
  files: number;
  /** The `before` and `after` scripts the checks hold. */
  scripts: number;
  /** The steps of every check. */
  steps: number;
  /** The runner the bundle is for. */
  target: MonitorBundleTarget;
  /**
   * The unzipped size in bytes of what the runner loads: the runtime and the data module, plus the layer for
   * `aws-lambda`. `bundle-summary.json` itself is not counted.
   */
  unzippedBytes: number;
  /** The pre-compiled validators: the check-file, environments-file and state schemas, and each response schema. */
  validators: number;
  /**
   * The most outbound requests one run can make: each check's request and `call` steps times its attempts
   * (`retries` + 1) times the fetches of one request with its redirects (`maxRedirects` + 1), plus each distinct Slack
   * webhook's post with its `429` retries (`slackMaxRetries` + 1). Workers users compare it with their plan's
   * subrequest limit. A script's own fetches (Lambda only) are not bounded and not counted.
   */
  worstCaseRequests: number;
}
