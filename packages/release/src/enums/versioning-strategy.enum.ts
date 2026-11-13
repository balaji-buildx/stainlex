/** The config's `versioning` value: how the next version follows from the current one (F38). */
export enum VersioningStrategy {
  /** Plain `X.Y.Z` bumps. UNCONFIRMED: not present in any observed Stainless repo. */
  default = 'default',
  /** A pre-release version's counter advances: `0.1.0-alpha.1` becomes `0.1.0-alpha.2`. */
  prerelease = 'prerelease',
}
