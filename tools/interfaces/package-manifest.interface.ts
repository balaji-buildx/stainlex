/** A group of npm dependencies: package name to version range. */
export type IDependencyGroup = Readonly<Record<string, string>>;

/**
 * The fields of a workspace `package.json` that the harness specs read.
 *
 * Only what a spec needs is declared; the real manifest carries more.
 */
export interface IPackageManifest {
  /** The package name, such as `@stainlex/conformance`. */
  readonly name: string;
  /** Runtime dependencies. */
  readonly dependencies?: IDependencyGroup;
  /** Development dependencies. */
  readonly devDependencies?: IDependencyGroup;
  /** Peer dependencies. */
  readonly peerDependencies?: IDependencyGroup;
  /** Optional dependencies. */
  readonly optionalDependencies?: IDependencyGroup;
}
