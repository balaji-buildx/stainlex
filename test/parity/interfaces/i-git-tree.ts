import type { IGitTreeEntry } from './i-git-tree-entry.js';

/**
 * A GitHub "get a tree" response with `recursive=1`, as far as the pin reads it (GitHub REST API,
 * Git trees).
 */
export interface IGitTree {
  /** The tree's own SHA-1. */
  sha: string;
  /** Every entry below the root, at any depth. */
  tree: IGitTreeEntry[];
  /** `true` when GitHub cut the listing short at its size limit. */
  truncated: boolean;
}
