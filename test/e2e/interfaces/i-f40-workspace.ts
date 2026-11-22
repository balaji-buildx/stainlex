/** The F40 acceptance's repositories and the released action, all under one temporary root (M6 task 596). */
export interface IF40Workspace {
  /** The temporary root, outside the repository, so no `node_modules` above it can be found. */
  readonly root: string;
  /** A depth-1 clone of the action's `dist/` committed as the root of a release ref. */
  readonly action: string;
  /** The `node_modules` directory holding links to the check toolchain packages. */
  readonly toolchain: string;
  /** The API repository: the readme fixture, with `main` and the pull requests' branches. */
  readonly api: string;
  /** The bare SDK repository the merge pushes `generated` and `next` to. */
  readonly sdkRemote: string;
}
