import type { IGitTrailer } from '@stainlex/repo';

/**
 * One commit message read as a Conventional Commit (F38). The message's first line is
 * `type(scope)!: description`; the footers are the `Key: value` lines of its last paragraph.
 */
export interface IConventionalCommit {
  /** The type as written, lower-cased: `feat`, `fix`, `docs`, `chore` and so on. */
  readonly type: string;
  /** The text in the parentheses after the type, or `null` when the message has none. */
  readonly scope: string | null;
  /** `true` for a `!` before the colon or a `BREAKING CHANGE` (or `BREAKING-CHANGE`) footer. */
  readonly isBreaking: boolean;
  /** The text after the colon on the first line. */
  readonly description: string;
  /**
   * The footers in message order, a continuation line joined to its footer with `\n`. A footer
   * written `Refs #12` has key `Refs` and value `#12`. Empty when the message has none.
   */
  readonly footers: readonly IGitTrailer[];
}
