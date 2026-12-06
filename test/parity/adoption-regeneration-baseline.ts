import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { createStainlexCore } from '@stainlex/core';
import { FailOnThreshold } from '@stainlex/diagnostics';
import { parseDocument } from 'yaml';

import type { IAdoptionInputs } from './interfaces/i-adoption-inputs.js';
import type { IAdoptionRegenerationFixture } from './interfaces/i-adoption-regeneration-fixture.js';
import { repositoryRoot } from './parity-run-support.js';

/** The version stainlex writes into a new SDK, which G0 carries at the manifest's version instead. */
const firstVersion = '0.1.0-alpha.1';

/**
 * Reads a fixture's pinned spec and config, both their own bytes: what G0, adopt, the rebuild and
 * every regeneration are built from.
 *
 * @param fixture - the fixture.
 * @returns their texts.
 */
export function readPinnedInputs(fixture: IAdoptionRegenerationFixture): IAdoptionInputs {
  return {
    specText: readFileSync(join(repositoryRoot, fixture.specPath), 'utf8'),
    configText: readFileSync(join(repositoryRoot, fixture.configPath), 'utf8'),
  };
}

/**
 * Reads the released version from a tree's `.release-please-manifest.json`.
 *
 * @param tree - the tree.
 * @returns the version of its root package.
 */
export function readManifestVersion(tree: string): string {
  const version: unknown = parseDocument(
    readFileSync(join(tree, '.release-please-manifest.json'), 'utf8'),
  ).get('.');
  if (typeof version !== 'string') {
    throw new Error(`${tree} has no root package version in its manifest`);
  }
  return version;
}

/**
 * Builds G0's tree: stainlex's own build of the pinned inputs through core, with its first version
 * replaced by the manifest's in every file that carries it.
 *
 * @param directory - where the export and the build go.
 * @param inputs - the pinned spec and config.
 * @param fixture - the target to write, and the `--target` selection the build takes (D110).
 * @returns the built tree.
 * @throws Error when the build wrote no tree for the target.
 */
export async function buildBaseline(
  directory: string,
  inputs: IAdoptionInputs,
  fixture: Pick<IAdoptionRegenerationFixture, 'target' | 'selectedTargets'>,
): Promise<string> {
  const { target } = fixture;
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'openapi.yml'), inputs.specText);
  writeFileSync(join(directory, 'stainless.yml'), inputs.configText);
  const outputRoot = join(directory, 'output');
  const outcome = await createStainlexCore({
    clock: { now: () => new Date(0) },
    random: { nextFloat: () => 0.5 },
  }).build({
    startDirectory: directory,
    configOverride: 'stainless.yml',
    specOverrides: ['openapi.yml'],
    isVerbose: false,
    allowRemoteRefs: false,
    failOn: FailOnThreshold.never,
    isTestStepSkipped: true,
    isIntegrating: false,
    isPushing: false,
    isResuming: false,
    scratchOutputRoot: outputRoot,
    selectedTargets: fixture.selectedTargets,
  });
  if (!outcome.writtenTargets.some((written) => written.target === target)) {
    throw new Error(`the baseline build wrote no ${target} SDK`);
  }
  return join(outputRoot, target);
}

/**
 * Writes the released version into G0's package manifest (`package.json`, `pyproject.toml`), where
 * T1 writes the manifest's version too: its `version` key's value, `"version": "…"` or
 * `version = "…"`. Other files that carry stainlex's first version keep it, as T1's do: their
 * extra-files entries have no version marker (`Release/ExtraFileNotUpdated`, observed on the first
 * adoption run).
 *
 * @param manifestPath - the package manifest in G0's tree.
 * @param version - the released version.
 * @throws Error when the manifest's `version` key does not hold stainlex's first version.
 */
export function writeReleasedVersion(manifestPath: string, version: string): void {
  const manifest = readFileSync(manifestPath, 'utf8');
  const versionKey = /("?version"?\s*[=:]\s*)"([^"]*)"/u;
  if (versionKey.exec(manifest)?.[2] !== firstVersion) {
    throw new Error(`${manifestPath} has no version key holding ${firstVersion}`);
  }
  writeFileSync(manifestPath, manifest.replace(versionKey, `$1"${version}"`));
}
