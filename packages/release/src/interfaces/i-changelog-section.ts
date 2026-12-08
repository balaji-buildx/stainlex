/**
 * One entry of the config's `changelog-sections`: a commit type and the heading it gets.
 * Observed as eleven entries, `test` and `ci` hidden (release workflow observed, §2).
 */
export interface IChangelogSection {
  /** The commit type, such as `feat`. */
  readonly type: string;
  /** The changelog heading, such as `Features`. */
  readonly section: string;
  /** Whether commits of this type stay out of the changelog; written only when `true`. */
  readonly hidden: boolean;
}
