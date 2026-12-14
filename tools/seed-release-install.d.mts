import type {
  IReleaseInstallSeedDependencies,
  IReleaseInstallRegistryPackage,
  IReleaseInstallSeedPlan,
  ISeedHost,
} from './interfaces/seed-plan.interface.ts';
import type { IDenoPins } from '@stainlex/monitor';
import type { IToolchainPackageLock } from '../apps/action/tools/toolchain-lockfile.mjs';

/** The pnpm script that seeds the release-install caches. */
export const seedCommand: string;

/** The registry the seed fetches from, without a trailing slash; npm keys the seeded cache by its URLs. */
export const registryUrl: string;

/** Computes the cache key: the shrinkwrap's integrity list, the Deno pins, the two zips' hashes and the lock. */
export function computeReleaseInstallCacheKey(
  shrinkwrap: IToolchainPackageLock,
  host?: ISeedHost,
  pins?: IDenoPins,
): string;

/** Plans the seed without running it; throws for a platform the pins carry no zip for. */
export function planReleaseInstallSeed(
  repositoryRoot: string,
  host?: ISeedHost,
  pins?: IDenoPins,
  shrinkwrap?: IToolchainPackageLock,
): IReleaseInstallSeedPlan;

/** Fails, naming `pnpm seed:release-install`, unless the npm cache, the Deno zips and the Deno registry files were seeded for the inputs. */
export function requireReleaseInstallSeed(
  repositoryRoot: string,
  host?: ISeedHost,
  pins?: IDenoPins,
  shrinkwrap?: IToolchainPackageLock,
): void;

/** Fails, naming both integrities, unless the bytes have the expected `sha512-` (or other SRI) integrity. */
export function verifyIntegrity(bytes: Buffer, integrity: string, subject: string): void;

/** Fails, listing them, when npm installed a package whose integrity is not the shrinkwrap's. */
export function verifyInstalledTree(
  projectDirectory: string,
  shrinkwrap: IToolchainPackageLock,
): void;

/** Reduces a downloaded packument to the locked version, deterministically; throws when the version or its integrity is not the lock's. */
export function reducePackument(packument: Buffer, entry: IReleaseInstallRegistryPackage): string;

/** Packs and installs the CLI online, keeps the Deno zips and registry files, records the key in all three caches and returns it. */
export function seedReleaseInstall(
  repositoryRoot: string,
  overrides?: Partial<IReleaseInstallSeedDependencies>,
): Promise<string>;
