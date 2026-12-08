import { observedChangelogSections } from './changelog.constant.js';

/** The footer keys that mark a breaking change; the Conventional Commits spec accepts both spellings. */
export const breakingChangeFooterKeys: readonly string[] = ['BREAKING CHANGE', 'BREAKING-CHANGE'];

/** The type of a generated commit that adds a method, and the first of {@link featureCommitTypes}. */
export const featureCommitType = 'feat';

/**
 * The commit types release-please bumps minor for (`default.ts:86@ea20bc26`, `prerelease.ts:208@ea20bc26`
 * in `googleapis/release-please`, pinned by `test/reference/release-please-ea20bc26`).
 */
export const featureCommitTypes: readonly string[] = [featureCommitType, 'feature'];

/**
 * The commit types the changelog shows in every observed Stainless repo: the eleven
 * `changelog-sections` of `release-please-config.json` less the two marked `hidden`, `test` and `ci`
 * (release workflow observed, §2). A release exists only when a commit of one of these types is in the
 * range (`base.ts:331@ea20bc26`, `base.ts:525@ea20bc26`), so the caller passes the repository's own
 * list in {@link IVersionRules.changelogCommitTypes} and this is the one Stainless sets.
 */
export const observedChangelogCommitTypes: readonly string[] = observedChangelogSections
  .filter((section) => !section.hidden)
  .map((section) => section.type);

/** The first version of a new SDK with no manifest (F38; the observed tag `v0.1.0-alpha.1`, release workflow observed §4). */
export const firstVersion = '0.1.0-alpha.1';

/** How many commit messages are read at once, so a long history never starts them all together. */
export const messageReadBatchSize = 16;
