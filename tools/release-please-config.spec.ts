import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { stainlexVersion } from '../packages/core/src/constants/stainlex-version.constant.js';

const repositoryRoot = join(import.meta.dirname, '..');

/**
 * Reads a repository file as text.
 *
 * @param relativePath - the path from the repository root.
 * @returns the file's text.
 */
function readRepositoryFile(relativePath: string): string {
  return readFileSync(join(repositoryRoot, relativePath), 'utf8');
}

/** The options of one package in `release-please-config.json` that the release relies on. */
interface IReleasePleasePackage {
  readonly 'release-type': string;
  readonly 'package-name': string;
  readonly 'include-component-in-tag': boolean;
  readonly draft: boolean;
  readonly 'force-tag-creation': boolean;
  readonly 'bump-minor-pre-major': boolean;
  readonly 'bump-patch-for-minor-pre-major'?: boolean;
  readonly 'extra-files': readonly string[];
}

/** The part of `release-please-config.json` the release relies on. */
interface IReleasePleaseConfig {
  readonly packages: Readonly<Record<string, IReleasePleasePackage>>;
}

/** One step of a workflow job. */
interface IWorkflowStep {
  readonly uses?: string;
}

/** The part of the release-please workflow the checks read. */
interface IReleasePleaseWorkflow {
  readonly on: { readonly push: { readonly branches: readonly string[] } };
  readonly permissions: Readonly<Record<string, string>>;
  readonly jobs: Readonly<Record<string, { readonly steps: readonly IWorkflowStep[] }>>;
}

const config = JSON.parse(readRepositoryFile('release-please-config.json')) as IReleasePleaseConfig;
const rootPackage = config.packages['.'];
const manifest = JSON.parse(readRepositoryFile('.release-please-manifest.json')) as Record<
  string,
  string
>;
const versionConstantPath = 'packages/core/src/constants/stainlex-version.constant.ts';
const workflowText = readRepositoryFile('.github/workflows/release-please.yml');
const workflow = parse(workflowText) as IReleasePleaseWorkflow;
const releasePleaseUses = Object.values(workflow.jobs)
  .flatMap((job) => job.steps)
  .map((step) => step.uses ?? '')
  .find((uses) => uses.startsWith('googleapis/release-please-action@'));

describe('the release-please configuration', () => {
  it('keeps version.txt, the manifest and stainlexVersion equal', () => {
    expect(readRepositoryFile('version.txt').trim()).toBe(stainlexVersion);
    expect(manifest['.']).toBe(stainlexVersion);
  });

  it('updates the one version constant through extra-files', () => {
    expect(rootPackage?.['extra-files']).toEqual([versionConstantPath]);
    const markerLines = readRepositoryFile(versionConstantPath)
      .split('\n')
      .filter((line) => line.startsWith('export ') && line.includes('x-release-please-version'));
    expect(markerLines).toEqual([
      `export const stainlexVersion = '${stainlexVersion}'; // x-release-please-version`,
    ]);
  });

  it('bumps the minor for a feat and the patch for a fix before 1.0', () => {
    expect(rootPackage?.['release-type']).toBe('simple');
    expect(rootPackage?.['bump-minor-pre-major']).toBe(true);
    expect(rootPackage).not.toHaveProperty('bump-patch-for-minor-pre-major');
  });

  it('creates a draft release with a plain v tag', () => {
    expect(rootPackage?.['package-name']).toBe('@stainlex/cli');
    expect(rootPackage?.draft).toBe(true);
    expect(rootPackage?.['force-tag-creation']).toBe(true);
    expect(rootPackage?.['include-component-in-tag']).toBe(false);
  });

  it('runs on push to main with the two write permissions only', () => {
    expect(workflow.on.push.branches).toEqual(['main']);
    expect(workflow.permissions).toEqual({ contents: 'write', 'pull-requests': 'write' });
  });

  // The action's commit SHA is not recorded anywhere yet (the workflow's TODO): this fails until the
  // controller pins it, then turns red, which is the cue to change `it.fails` to `it`.
  it.fails('pins the release-please action by SHA', () => {
    expect(releasePleaseUses).toMatch(/^googleapis\/release-please-action@[0-9a-f]{40} # v\d+/u);
  });
});
