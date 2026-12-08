import type { IAdoptionStatsFile } from './i-adoption-stats-file.js';

/**
 * What `AdoptionLayoutService` read from a repo: each detection signal of repo adoption §1.
 */
export interface IAdoptionLayoutSignals {
  /** The ref `generated` is read through: its local head when there is one, else a remote-tracking ref. */
  generatedRef: string;
  /** The ref the integrated branch is read through, chosen like {@link generatedRef}. */
  integratedRef: string;
  /** The integrated branch's name: `next` when production was linked, else `main`. */
  integratedBranch: string;
  /** The `.stats.yml` on `generated`, or `null` when it has none. */
  stats: IAdoptionStatsFile | null;
  /** Whether `release-please-config.json` is on the integrated branch. */
  hasReleasePleaseConfig: boolean;
  /** Whether `.release-please-manifest.json` is on the integrated branch. */
  hasReleasePleaseManifest: boolean;
  /** The branches that start `release-please--branches--`, sorted. */
  releaseBranches: readonly string[];
  /** Stainless working branches (`codegen/*`, `integrated/*`, the two merge-conflict branches), sorted. */
  workingBranches: readonly string[];
  /** The names under `scripts/` on the integrated branch. */
  scripts: readonly string[];
  /** The names under `.github/workflows/` on the integrated branch. */
  workflows: readonly string[];
  /** Whether `stainless/workspace.json` is on the integrated branch. */
  hasStlcWorkspace: boolean;
}
