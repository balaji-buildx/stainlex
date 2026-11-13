/**
 * The top-level keys of `release-please-config.json` stainlex supports, in the order the observed
 * Stainless SDKs write them (release workflow observed, §2; `an-py release-please-config.json:2-63`).
 * `packages` and `$schema` are structure; the rest are M6 design §3.2.7's list plus `release-type`
 * and `extra-files`, which that table carries inside the root package.
 */
export const supportedConfigKeys: readonly string[] = [
  'packages',
  '$schema',
  'include-v-in-tag',
  'include-component-in-tag',
  'versioning',
  'prerelease',
  'bump-minor-pre-major',
  'bump-patch-for-minor-pre-major',
  'pull-request-header',
  'pull-request-title-pattern',
  'changelog-sections',
  'release-type',
  'extra-files',
];

/** The keys of one `changelog-sections` entry, in file order. */
export const changelogSectionKeys: readonly string[] = ['type', 'section', 'hidden'];

/** The keys of one object `extra-files` entry, in file order. */
export const jsonExtraFileKeys: readonly string[] = ['type', 'path', 'jsonpath'];
