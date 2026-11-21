/**
 * A git identity: the name and email a commit records for its author (see `git commit-tree`).
 */
export interface IGitIdentity {
  /** The name, as `GIT_AUTHOR_NAME` takes it. */
  readonly name: string;
  /** The email, as `GIT_AUTHOR_EMAIL` takes it. */
  readonly email: string;
}
