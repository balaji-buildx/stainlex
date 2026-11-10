import type { IGitTrailer } from './i-git-trailer.js';

/** A commit message: its subject and body, and the trailers that end it. */
export interface IGitCommitMessage {
  /** The subject and body, as written before any trailer. */
  readonly text: string;
  /** Trailers appended after a blank line, in order. Empty for none. */
  readonly trailers: readonly IGitTrailer[];
}
