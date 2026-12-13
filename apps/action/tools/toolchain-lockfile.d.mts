/** What `buildToolchainProject` builds a project from. */
export interface IToolchainProjectOptions {
  /** The project's name, in its `package.json` and its lockfile. */
  readonly name: string;
  /** The project's version, in its `package.json` and its lockfile. */
  readonly version: string;
  /** Whether the `package.json` is `private`; the published CLI's is not. */
  readonly isPrivate: boolean;
  /** The root importer packages of `pnpm-lock.yaml` the project installs, each pinned to its locked version. */
  readonly packageNames: readonly string[];
}

/** One package of the generated npm lockfile. */
export interface IToolchainLockPackage {
  /** The project's name; only on the project entry (`''`). */
  readonly name?: string;
  /** The exact version. */
  readonly version: string;
  /** The tarball's integrity from `pnpm-lock.yaml`; absent only on the project entry. */
  readonly integrity?: string;
  /** Set when only optional dependencies reach the package. */
  readonly optional?: boolean;
  /** The package's dependencies by name, each at its exact version. */
  readonly dependencies?: Readonly<Record<string, string>>;
  /** The package's optional dependencies by name, each at its exact version. */
  readonly optionalDependencies?: Readonly<Record<string, string>>;
  /** The operating systems the package installs on, when it is limited. */
  readonly os?: readonly string[];
  /** The CPU architectures the package installs on, when it is limited. */
  readonly cpu?: readonly string[];
}

/** The project's `package.json`. */
export interface IToolchainPackageJson {
  readonly name: string;
  readonly version: string;
  /** `true` for a private project; absent otherwise. */
  readonly private?: true;
  /** Each installed package at its exact locked version. */
  readonly dependencies: Readonly<Record<string, string>>;
}

/** The project's npm lockfile, format 3. */
export interface IToolchainPackageLock {
  readonly name: string;
  readonly version: string;
  readonly lockfileVersion: number;
  readonly requires: boolean;
  /** Every package by its `node_modules` path; `''` is the project itself. */
  readonly packages: Readonly<Record<string, IToolchainLockPackage>>;
}

/** The project `buildToolchainProject` builds. */
export interface IToolchainProject {
  readonly packageJson: IToolchainPackageJson;
  readonly packageLock: IToolchainPackageLock;
}

/**
 * Builds a project's `package.json` and npm lockfile from `pnpm-lock.yaml`, offline.
 *
 * @throws Error when the root importer lacks a package, a version cannot be pinned, a package has no
 *   integrity, or the tree would load a wrong version.
 */
export function buildToolchainProject(
  repositoryRoot: string,
  options: IToolchainProjectOptions,
): IToolchainProject;
