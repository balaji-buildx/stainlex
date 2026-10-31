import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

import { createArtefactsModule } from './artefacts.module.js';
import { loadAcmeFixture } from './services/acme-fixture.spec-support.js';

const hostedStainlessChecker = fileURLToPath(
  new URL('../../../tools/check-no-hosted-stainless.mjs', import.meta.url),
);

describe('createArtefactsModule', () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-artefacts-'));

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  it('no output contains a hosted-Stainless identifier (F34 acceptance 6)', async () => {
    const { config, model } = await loadAcmeFixture();
    const artefacts = createArtefactsModule();
    const outputFiles = [
      artefacts.statsFileService.build(model),
      ...artefacts.typeScriptPackageFilesService.build(model, config),
      artefacts.readmeFileService.build(model, config),
    ];
    for (const file of outputFiles) {
      const path = join(temporaryRoot, 'packages', 'acme-sdk', file.path);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, file.content);
    }

    // The checker exits non-zero, which makes execFileSync throw, when it finds an identifier.
    const checkerOutput = execFileSync(
      process.execPath,
      [hostedStainlessChecker, '--root', temporaryRoot],
      { encoding: 'utf8' },
    );

    expect(checkerOutput).toContain('No hosted-Stainless identifiers');
  });
});
