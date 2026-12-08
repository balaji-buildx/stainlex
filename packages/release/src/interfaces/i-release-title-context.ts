/** The resolved inputs a release PR's title is read against (F38 "Overrides"). */
export interface IReleaseTitleContext {
  /** The config's `pull-request-title-pattern`, such as `release: ${version}`. */
  readonly titlePattern: string;
  /** The version the commits ask for on this run. */
  readonly computedVersion: string;
  /** The manifest's version, or `null` before the first release. */
  readonly currentVersion: string | null;
}
