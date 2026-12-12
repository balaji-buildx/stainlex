import type { IMonitorBundleOutcome } from '@stainlex/monitor';

/** What a spec asks `buildWorkersAcceptanceBundle` for. */
export interface IWorkersAcceptanceBundleRequest {
  /** The spec's scratch directory; the bundle is written to `<scratchRoot>/<name>`. */
  scratchRoot: string;
  /** The runtimes from `buildScratchRuntimes`. */
  runtimeDirectory: string;
  /** The check directory to bundle, its placeholders already filled. */
  checkDirectory: string;
  /** The bundle's directory name under the scratch directory. */
  name: string;
}

/** The outcome of `monitor bundle --target cloudflare-workers` into a scratch directory (a test fixture shape). */
export interface IWorkersAcceptanceBundle {
  /** The bundle's root: `index.mjs`, `monitor-data.mjs` and `bundle-summary.json`, written only if not refused. */
  directory: string;
  /** What `monitor bundle` answered, a refusal included. */
  outcome: IMonitorBundleOutcome;
}
