/**
 * The tree shapes the scripted GitHub API serves, as `git/get-tree` answers them: a subset-plus of
 * the pinned description's `git-tree` schema (commit `e4d3628f`), with the fields it requires.
 */

/** One entry of a tree (schema `git-tree`, `tree[]`), with the fields it requires. */
export interface IGithubTreeEntry {
  readonly path: string;
  readonly mode: string;
  /** `blob` for a file, `tree` for a directory. */
  readonly type: string;
  readonly sha: string;
}

/** A tree (schema `git-tree`), with the fields it requires. */
export interface IGithubTree {
  readonly sha: string;
  readonly truncated: boolean;
  readonly tree: readonly IGithubTreeEntry[];
}

/** A tree a test seeds: the files at a revision, and whether GitHub cuts the listing. */
export interface IGithubTreeSeed {
  /** The repository-relative paths of the files. */
  readonly paths: readonly string[];
  /** The `truncated` the fake answers with. */
  readonly isTruncated: boolean;
}
