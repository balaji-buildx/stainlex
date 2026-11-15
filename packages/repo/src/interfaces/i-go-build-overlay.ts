/**
 * The file `go vet -overlay` reads (`go help build`): each real file path the build reads from
 * another file instead. Its one key is Go's own name.
 */
export interface IGoBuildOverlay {
  /** The absolute path of each file replaced, to the absolute path of the file read in its place. */
  readonly Replace: Readonly<Record<string, string>>;
}
