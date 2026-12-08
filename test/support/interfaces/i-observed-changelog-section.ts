/** One `changelog-sections` entry of `release-please-config.json`, as the observed configs write it. */
export interface IObservedChangelogSection {
  /** The commit type, such as `fix`. */
  readonly type: string;
  /** The changelog heading, such as `Bug Fixes`. */
  readonly section: string;
  /** Present and `true` for a type kept out of the changelog (`test` and `ci`). */
  readonly hidden?: boolean;
}
