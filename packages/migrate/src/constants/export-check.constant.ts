import type { IManualExportItem } from '../interfaces/i-manual-export-item.js';

/**
 * The items of the export list that no file can show (migration overview, X4 and X8–X11): the
 * check lists them and never claims them done.
 */
export const manualExportItems: readonly IManualExportItem[] = [
  { id: 'X4', description: 'Export each Studio config branch and each preview branch.' },
  { id: 'X8', description: 'Save the custom-code patches gist for cross-checking.' },
  {
    id: 'X9',
    description: 'Inventory the names of secrets, trusted-publisher entries and release settings.',
  },
  { id: 'X10', description: 'Fork the docs project into your own organisation.' },
  {
    id: 'X11',
    description: 'Record the spec-sync URL, the hosted MCP URL and the pinned generator version.',
  },
];

/** The integrated branch of a repository linked to production, then of one that never was (repo adoption §1). */
export const integratedBranchCandidates: readonly string[] = ['next', 'main'];

/** The file release-please keeps the released version in (repo adoption §4). */
export const releaseManifestPath = '.release-please-manifest.json';

/** The root package's version in the manifest: `"." : "<version>"`. */
export const rootVersionPattern = /"\."\s*:\s*"([^"]+)"/;

/** Observed release tags are `v<version>` (reference SDKs: `v0.90.0`, `v1.31.0`); UNCONFIRMED for component-prefixed repositories. */
export const releaseTagPrefix = 'v';

/** The generated API reference X12 requires at the release tag. */
export const apiReferenceName = 'api.md';

/** The test directory X12 requires at the release tag (TypeScript and Python SDKs; observed). */
export const testDirectoryName = 'tests';

/** Go SDKs keep tests beside the code instead of in a directory (observed, `an-go model_test.go`). */
export const goTestFileSuffix = '_test.go';
