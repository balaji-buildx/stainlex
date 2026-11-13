import type { IStainlessLayoutFiles } from './interfaces/i-stainless-layout-files.js';
import type { StainlessTestLayout } from './interfaces/stainless-test-layout.js';

/** A one-line `.stats.yml`: the endpoint count and nothing else (plain Stainless, and the stlc era). */
const oneLineStats: ReadonlyArray<readonly [string, string]> = [
  ['.stats.yml', 'configured_endpoints: 12\n'],
];

/**
 * The `.stats.yml` of a repo whose hashes are present: all four keys (stainless-api-cli's shape).
 * The hashes are 32 hex characters and the URL names no real host.
 */
const hashedStats: ReadonlyArray<readonly [string, string]> = [
  [
    '.stats.yml',
    [
      'configured_endpoints: 12',
      `openapi_spec_url: https://example.invalid/openapi-${'a'.repeat(64)}.yml`,
      `openapi_spec_hash: ${'b'.repeat(32)}`,
      `config_hash: ${'c'.repeat(32)}`,
      '',
    ].join('\n'),
  ],
];

/**
 * What each layout writes: the files on `generated`'s root commit, and the files the customer
 * adds on the integrated branch. A layout is a set of repository files, so no signal the detector
 * reads is faked.
 */
export const stainlessLayoutFiles: Readonly<
  Record<StainlessTestLayout, IStainlessLayoutFiles>
> = {
  plain: { generatedFiles: oneLineStats, customerFiles: [], integratedBranch: null },
  hashesPresent: { generatedFiles: hashedStats, customerFiles: [], integratedBranch: null },
  partlyMigrated: {
    generatedFiles: oneLineStats,
    customerFiles: [['.github/workflows/stlc-sync.yml', 'name: sync\non: workflow_dispatch\n']],
    integratedBranch: null,
  },
  neverLinked: { generatedFiles: oneLineStats, customerFiles: [], integratedBranch: 'main' },
  stlc: {
    generatedFiles: oneLineStats,
    customerFiles: [['stainless/workspace.json', '{"output_path": "."}\n']],
    integratedBranch: null,
  },
  castiron: {
    generatedFiles: [['.castiron.stats.yml', 'configured_endpoints: 12\n']],
    customerFiles: [],
    integratedBranch: null,
  },
};
