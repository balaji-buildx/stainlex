import type { IConventionalCommit } from './i-conventional-commit.js';

/** A Conventional Commit with the hash its changelog entry links to (F38). */
export interface IChangelogCommit extends IConventionalCommit {
  /** The commit's full 40-character hash, lower-case hex; the entry shows its first seven characters. */
  readonly sha: string;
}
