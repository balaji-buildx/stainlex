/**
 * One release asset as the config names it: the name the release shows and where the file is.
 */
export interface IReleaseAssetSource {
  /** The name the release shows. */
  readonly name: string;
  /** The file's path from the repository root, as written in the config. */
  readonly path: string;
}
