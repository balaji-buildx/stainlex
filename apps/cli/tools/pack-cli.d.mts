/** What `packCli` wrote. */
export interface IPackedCli {
  /** The `.tgz` `npm pack` wrote, `<packageDirectory>/stainlex-cli-<version>.tgz`. */
  readonly tarballPath: string;
  /** The staged package the tarball was packed from. */
  readonly packageDirectory: string;
  /** The tarball's size in bytes. */
  readonly sizeBytes: number;
  /** The tarball's `sha512-` integrity, as npm reports it. */
  readonly integrity: string;
}

/**
 * Stages the published `@stainlex/cli` in `outDirectory` (the bundle, `package.json`,
 * `npm-shrinkwrap.json`, the licences and the README) and packs it with `npm pack` (release 0.1, R1).
 *
 * @throws Error when the bundle fails or `npm pack` does not exit 0.
 */
export function packCli(outDirectory: string): Promise<IPackedCli>;
