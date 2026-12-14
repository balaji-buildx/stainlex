import type { IToolchainPackageLock } from '../../../apps/action/tools/toolchain-lockfile.mjs';

/**
 * The packed `@stainlex/cli` installed into an empty project outside the repository, as the release
 * tarball suite (release 0.1, R3, task 1122) installs it.
 */
export interface IInstalledCli {
  /** The suite's scratch directory under the operating system's temp directory; removed after the suite. */
  readonly scratchDirectory: string;
  /** The empty npm project the CLI was installed into. */
  readonly projectDirectory: string;
  /** The installed bin's entry point, `node_modules/@stainlex/cli/dist/stainlex.mjs`, run with `node`. */
  readonly binPath: string;
  /** The `STAINLEX_CACHE_DIR` every run of the installed CLI gets, inside the scratch directory. */
  readonly cacheDirectory: string;
  /** The shrinkwrap packed into the tarball, which the installed tree must equal. */
  readonly shrinkwrap: IToolchainPackageLock;
  /** What `npm install` printed. */
  readonly installOutput: string;
}

/** One package of `npm ls --all --json`: the fields the suite compares against the shrinkwrap. */
export interface INpmLsPackage {
  /** The installed version; absent for an optional package npm skipped on this platform. */
  readonly version?: string;
  /** Set when npm expected the package and found none. */
  readonly missing?: boolean;
  /** Set when the installed version does not satisfy what its parent asks for. */
  readonly invalid?: string;
  /** Set when nothing asks for the package. */
  readonly extraneous?: boolean;
  /** The packages installed below this one, by name. */
  readonly dependencies?: Readonly<Record<string, INpmLsPackage>>;
}
