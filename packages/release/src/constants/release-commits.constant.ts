import { VersionBump } from '../enums/version-bump.enum.js';

/**
 * The commit types that bump a version on their own, and what each bumps (F38: `feat` bumps minor;
 * `fix` and `docs` bump patch). Every other type, `chore`, `refactor`, `perf` and the rest, bumps
 * nothing unless it is breaking; that no other type releases is UNCONFIRMED against Stainless.
 */
export const bumpByCommitType: Readonly<Record<string, VersionBump>> = {
  feat: VersionBump.minor,
  fix: VersionBump.patch,
  docs: VersionBump.patch,
};

/** The footer keys that mark a breaking change; the Conventional Commits spec accepts both spellings. */
export const breakingChangeFooterKeys: readonly string[] = ['BREAKING CHANGE', 'BREAKING-CHANGE'];

/** The first pre-release number of a new SDK: `0.1.0-alpha.1` (F38). */
export const firstPrereleaseNumber = 1;

/** The first version's core: `0.1.0` (F38). */
export const firstVersionCore = '0.1.0';

/** How many commit messages are read at once, so a long history never starts them all together. */
export const messageReadBatchSize = 16;
