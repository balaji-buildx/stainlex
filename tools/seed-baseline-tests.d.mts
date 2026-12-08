import type { IPackageManifest } from './interfaces/package-manifest.interface.ts';
import type {
  IBaselineSource,
  IBaselineTestInstallPlan,
  IBaselineTestsEntry,
  IBaselineTestsManifest,
  ISeedHost,
} from './interfaces/seed-plan.interface.ts';

/** The pnpm script that seeds the baseline test toolchains. */
export const seedCommand: string;

/** The seed manifest, relative to the repository root. */
export const manifestFile: string;

/** Reads the seed manifest. */
export function loadBaselineManifest(repositoryRoot: string): IBaselineTestsManifest;

/** Lists the baselines the seed installs: every one the manifest names, except one it marks `unseededBaselines`. */
export function listSeededBaselines(manifest: IBaselineTestsManifest): IBaselineTestsEntry[];

/** The message a baseline seed or install fails with, naming the fetch and seed commands. */
export function baselineMissHint(baseline: IBaselineTestsEntry, reason: string): string;

/** Finds a baseline's pinned tree, lockfile and manifest in its reference cache. */
export function resolveBaselineSource(
  repositoryRoot: string,
  baseline: IBaselineTestsEntry,
): IBaselineSource;

/** Prunes a baseline's `package.json` to its runtime dependencies and jest toolchain. */
export function toBaselineTestManifest(
  packageManifest: IPackageManifest,
  toolchain: readonly string[],
): IPackageManifest;

/** Lists every `name@version` a pnpm v9 or yarn v1 lockfile resolves. */
export function listLockedPackages(lockfileName: string, lockfile: string): Set<string>;

/** Refuses a resolved `pnpm-lock.yaml` holding a `name@version` the pinned lockfile does not; returns the resolved set. */
export function assertPinnedVersions(
  baseline: IBaselineTestsEntry,
  source: IBaselineSource,
  resolvedLockfile: string,
): string[];

/** Plans one baseline's test-toolchain install in a scratch directory, online or offline. */
export function planBaselineTestInstall(
  repositoryRoot: string,
  baseline: IBaselineTestsEntry,
  scratchDirectory: string,
  offline: boolean,
): IBaselineTestInstallPlan;

/** The seed's cache key: the manifest, the pinned lockfile and manifest hashes, and the machine. */
export function buildBaselineSeedKey(repositoryRoot: string, host?: ISeedHost): string;

/** Fetches each baseline's pinned files, then installs its test toolchain online into pnpm's store. */
export function seedBaselineTests(repositoryRoot: string): void;
