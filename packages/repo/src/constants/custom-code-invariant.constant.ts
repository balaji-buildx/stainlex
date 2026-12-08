/**
 * The files the release process edits, which the custom-code invariant never compares (M6 design
 * §3.2.6): the changelog and the release-please manifest. The `extra-files` come from the request.
 */
export const releaseManagedPaths: readonly string[] = [
  'CHANGELOG.md',
  '.release-please-manifest.json',
];

/** How many hunks one `git patch-id` call reads, so its output (one short line each) is never cut. */
export const patchIdBatchSize = 100;
