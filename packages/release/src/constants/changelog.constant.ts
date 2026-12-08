import type { IChangelogSection } from '../interfaces/i-changelog-section.js';

/**
 * The `changelog-sections` of every observed Stainless config, in file order: eleven entries, `test`
 * and `ci` hidden (release workflow observed, §2). A new repository's config starts from this list.
 */
export const observedChangelogSections: readonly IChangelogSection[] = [
  { type: 'feat', section: 'Features', hidden: false },
  { type: 'fix', section: 'Bug Fixes', hidden: false },
  { type: 'perf', section: 'Performance Improvements', hidden: false },
  { type: 'revert', section: 'Reverts', hidden: false },
  { type: 'chore', section: 'Chores', hidden: false },
  { type: 'docs', section: 'Documentation', hidden: false },
  { type: 'style', section: 'Styles', hidden: false },
  { type: 'refactor', section: 'Refactors', hidden: false },
  { type: 'test', section: 'Tests', hidden: true },
  { type: 'build', section: 'Build System', hidden: false },
  { type: 'ci', section: 'Continuous Integration', hidden: true },
];

/** The prefix of a release tag when the config's `include-v-in-tag` is true: `v1.31.0`. */
export const releaseTagPrefix = 'v';

/** The heading of the breaking-change list, `### ⚠ BREAKING CHANGES` (`an-go` `CHANGELOG.md:586@80df704`). */
export const breakingChangesHeading = '⚠ BREAKING CHANGES';

/** How many characters of a commit's hash its changelog link shows (`an-go` `CHANGELOG.md:9@80df704`). */
export const shortHashLength = 7;
