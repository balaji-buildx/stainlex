/**
 * The push push mode looks at (M6 task 589), read from a push event to a branch that carried at
 * least one commit.
 */
export interface IPushedCommits {
  /** The commit at the tip of the pushed branch (`after`). */
  after: string;
  /** The pushed branch, without `refs/heads/`. */
  branch: string;
  /** The commits the push listed (`commits[].id`), in the event's order. */
  commits: readonly string[];
}
