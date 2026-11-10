import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FileHeaderService } from '@stainlex/target-typescript';
import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';

import { buildModel, typeScriptWriter } from './sdk-pipeline.spec-support.js';
import { TypeScriptExportsMapService } from './typescript-exports-map.service.js';
import { TypeScriptPackageFilesService } from './typescript-package-files.service.js';

/** The normalizer fixtures, whose spec and config stand in for a small real SDK. */
const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/sdk-model/normalizer/', import.meta.url),
);

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-edition-package-manager-'));

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Writes the normalizer SDK's source and package files under a config whose `edition:` line is
 * replaced, with no `targets.typescript.edition` set.
 *
 * @param edition - the top-level `edition:` date.
 * @returns every written file.
 */
async function writeSdkAtEdition(edition: string): Promise<readonly IOutputFile[]> {
  const config = readFileSync(
    join(fixtureDirectory, 'edition-2026-02-23.stainless.yml'),
    'utf8',
  ).replace(/^edition: .*$/m, `edition: ${edition}`);
  const model = await buildModel(
    temporaryDirectory,
    readFileSync(join(fixtureDirectory, 'openapi.yml'), 'utf8'),
    config,
  );
  const sourceFiles = await typeScriptWriter.write(model, { generatorVersion: '0.0.0-test' });
  const packageFiles = new TypeScriptPackageFilesService(
    new FileHeaderService(),
    new TypeScriptExportsMapService(),
  ).build(
    model,
    sourceFiles.map(({ path }) => path),
  );
  return [...sourceFiles, ...packageFiles];
}

/** Finds one written file's contents, failing the test when it is missing. */
function readWritten(files: readonly IOutputFile[], path: string): string {
  const found = files.find((file) => file.path === path);
  if (found === undefined) {
    throw new Error(`nothing was written at ${path}`);
  }
  return found.content;
}

describe('the edition-resolved package manager in written output (F3 acceptance 1, F21)', () => {
  it('f3-acceptance-1-output: edition 2026-01-30 with no typescript edition resolves to typescript.2025-10-08 and writes yarn scripts and no pnpm workspace file', async () => {
    const files = await writeSdkAtEdition('2026-01-30');

    expect(readWritten(files, 'scripts/bootstrap')).toContain('yarn install');
    expect(readWritten(files, 'scripts/lint')).not.toContain('pnpm');
    expect(files.some(({ path }) => path === 'pnpm-workspace.yaml')).toBe(false);
  });
});
