/**
 * The check toolchain's npm lockfile as the bundle step writes it (`dist/check-toolchain/
 * package-lock.json`, M6 task 596, fix round 2), with the fields the bundle spec reads.
 */
export interface IToolchainLockfile {
  /** The lockfile format, `3`. */
  readonly lockfileVersion: number;
  /** Every package by its `node_modules` path; `''` is the toolchain project itself. */
  readonly packages: Readonly<Record<string, IToolchainLockfileEntry>>;
}

/** One package of the toolchain lockfile. */
export interface IToolchainLockfileEntry {
  /** The exact version. */
  readonly version: string;
  /** The tarball's integrity, from `pnpm-lock.yaml`; absent only on the project entry. */
  readonly integrity?: string;
  /** Where the tarball lives; never written, so the configured registry is used. */
  readonly resolved?: string;
  /** Set when only optional dependencies reach the package. */
  readonly optional?: boolean;
  /** The operating systems the package installs on, when it is limited. */
  readonly os?: readonly string[];
  /** The project's dependencies; only on the project entry here. */
  readonly dependencies?: Readonly<Record<string, string>>;
}
