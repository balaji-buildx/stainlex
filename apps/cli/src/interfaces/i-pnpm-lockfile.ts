/**
 * The parts of `pnpm-lock.yaml` the release manifest spec reads to check the manifest against: the
 * root importer's resolved versions and each package's integrity.
 */
export interface IPnpmLockfile {
  /** The workspace importers by path; `'.'` is the repository root. */
  readonly importers: Readonly<Record<string, IPnpmLockfileImporter>>;
  /** Every resolved package by `name@version`. */
  readonly packages: Readonly<Record<string, IPnpmLockfilePackage>>;
}

/** One importer's direct dependencies. */
export interface IPnpmLockfileImporter {
  /** Its `dependencies` by name. */
  readonly dependencies?: Readonly<Record<string, IPnpmLockfileSpecifier>>;
  /** Its `devDependencies` by name. */
  readonly devDependencies?: Readonly<Record<string, IPnpmLockfileSpecifier>>;
}

/** A direct dependency as the importer resolves it. */
export interface IPnpmLockfileSpecifier {
  /** The resolved version, possibly with a peer suffix. */
  readonly version: string;
}

/** One resolved package. */
export interface IPnpmLockfilePackage {
  /** Where and how it is fetched. */
  readonly resolution: IPnpmLockfileResolution;
}

/** A package's resolution. */
export interface IPnpmLockfileResolution {
  /** The tarball's integrity hash. */
  readonly integrity: string;
}
