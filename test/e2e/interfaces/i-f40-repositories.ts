/** One API repository and the bare SDK repository its merges and builds push to (M6 task 596). */
export interface IF40Repositories {
  /** The API repository: the readme fixture, with `main` and the pull requests' branches. */
  readonly api: string;
  /** The bare SDK repository `generated` and `next` are pushed to. */
  readonly sdkRemote: string;
}
