/**
 * A path a target's output path must never be, or contain, because a build replaces everything at
 * its output path.
 */
export interface IProtectedPath {
  /** What the path is, for the refusal message: `the config file`, `the home directory`. */
  description: string;
  /** The path, absolute. */
  path: string;
}
