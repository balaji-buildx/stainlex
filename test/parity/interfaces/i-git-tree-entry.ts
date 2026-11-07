/**
 * One entry of a GitHub "get a tree" response, as far as the pin reads it (GitHub REST API, Git
 * trees, `GET /repos/{owner}/{repo}/git/trees/{tree_sha}`).
 */
export interface IGitTreeEntry {
  /** The path from the repository root. */
  path: string;
  /** `blob` for a file, `tree` for a directory, `commit` for a submodule. */
  type: string;
  /** The git object SHA-1: for a blob, the SHA-1 of `blob <size>\0` followed by its bytes. */
  sha: string;
}
