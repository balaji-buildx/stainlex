import { describe, expect, it } from 'vitest';

import reference from './anthropic-0.85.0/reference.json' with { type: 'json' };
import { ParityWorkspace, toTypeScriptOnlyConfig } from './parity-workspace.js';

/** A SHA-256 no fetched file has. */
const wrongSha256 = '0'.repeat(64);

describe('ParityWorkspace: the pinned files', () => {
  it('refuses a missing api.md and names pnpm parity:fetch', () => {
    const workspace = new ParityWorkspace('anthropic-0.85.0', {
      ...reference,
      apiMdCacheFile: 'no-such-api.md',
    });

    expect(() => workspace.readApiMd()).toThrow(
      /no-such-api\.md is not cached at .* Run pnpm parity:fetch once/,
    );
  });

  it('refuses an api.md whose SHA-256 is not the pinned one and names pnpm parity:fetch', () => {
    const workspace = new ParityWorkspace('anthropic-0.85.0', {
      ...reference,
      apiMdSha256: wrongSha256,
    });

    expect(() => workspace.readApiMd()).toThrow(
      `The cached ${reference.apiMdCacheFile} has SHA-256 ${reference.apiMdSha256}, not the pinned ${wrongSha256}. Delete it and run pnpm parity:fetch.`,
    );
  });

  it('a missing test-file copy refuses the run naming pnpm parity:fetch', () => {
    const workspace = new ParityWorkspace('anthropic-0.85.0', {
      ...reference,
      tests: {
        ...reference.tests,
        files: [{ path: 'tests/no-such.test.ts', sha256: wrongSha256 }],
      },
    });

    expect(() => workspace.readPinnedTestFile('tests/no-such.test.ts')).toThrow(
      /no-such\.test\.ts is not cached at .* Run pnpm parity:fetch once/,
    );
  });

  it('a test file whose hash differs refuses the run naming pnpm parity:fetch', () => {
    const [pinned] = reference.tests.files;
    if (pinned === undefined) {
      throw new Error('reference.json pins no test file.');
    }
    const workspace = new ParityWorkspace('anthropic-0.85.0', {
      ...reference,
      tests: { ...reference.tests, files: [{ path: pinned.path, sha256: wrongSha256 }] },
    });

    expect(() => workspace.readPinnedTestFile(pinned.path)).toThrow(
      `has SHA-256 ${pinned.sha256}, not the pinned ${wrongSha256}. Delete it and run pnpm parity:fetch.`,
    );
  });
});

describe('ParityWorkspace: the TS-only build config', () => {
  it('drops the Python and Go targets, which the TS build gives no output path', () => {
    const configText = [
      'targets:',
      "  typescript: { package_name: '@anthropic-ai/sdk' }",
      '  python: { package_name: anthropic }',
      '  go: { package_name: anthropic }',
      '',
    ].join('\n');

    expect(toTypeScriptOnlyConfig(configText)).toBe(
      "targets:\n  typescript: { package_name: '@anthropic-ai/sdk' }\n",
    );
  });

  it('leaves a TS-only config byte-identical', () => {
    const configText = "# a comment\ntargets:\n  typescript:   { package_name: 'x' }\n";

    expect(toTypeScriptOnlyConfig(configText)).toBe(configText);
  });
});
