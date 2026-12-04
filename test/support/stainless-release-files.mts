import type { IObservedChangelogSection } from './interfaces/i-observed-changelog-section.js';

/**
 * The eleven `changelog-sections` every observed config holds, in their order, `test` and `ci`
 * hidden (release workflow observed §2, `an-py release-please-config.json:14-61@40155da`).
 */
const observedChangelogSections: readonly IObservedChangelogSection[] = [
  { type: 'feat', section: 'Features' },
  { type: 'fix', section: 'Bug Fixes' },
  { type: 'perf', section: 'Performance Improvements' },
  { type: 'revert', section: 'Reverts' },
  { type: 'chore', section: 'Chores' },
  { type: 'docs', section: 'Documentation' },
  { type: 'style', section: 'Styles' },
  { type: 'refactor', section: 'Refactors' },
  { type: 'test', section: 'Tests', hidden: true },
  { type: 'build', section: 'Build System' },
  { type: 'ci', section: 'Continuous Integration', hidden: true },
];

/**
 * Writes the integrated branch's `release-please-config.json`: every field the release package
 * requires, with the values release workflow observed §2 records, and no `extra-files`.
 *
 * @param releaseType - `node` for a TypeScript SDK, `go` for a Go one (observed per repository).
 * @returns the file's text, two-space indented with a final newline.
 */
export function renderReleasePleaseConfig(releaseType: string): string {
  const config = {
    packages: { '.': {} },
    $schema:
      'https://raw.githubusercontent.com/stainless-api/release-please/main/schemas/config.json',
    'include-v-in-tag': true,
    'include-component-in-tag': false,
    versioning: 'prerelease',
    prerelease: true,
    'bump-minor-pre-major': true,
    'bump-patch-for-minor-pre-major': false,
    'pull-request-header': 'Automated Release PR',
    'pull-request-title-pattern': `release: $${'{version}'}`,
    'changelog-sections': observedChangelogSections,
    'release-type': releaseType,
    'extra-files': [],
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}
