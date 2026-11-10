import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SpecPointerService } from '@stainlex/openapi';
import { type ICasingModel, ModelNamingService } from '@stainlex/sdk-model';
import { createTypescriptModule } from '@stainlex/target-typescript';
import { afterAll, describe, expect, it } from 'vitest';

import { createArtefactsModule } from './artefacts.module.js';
import { loadAcmeFixture } from './services/acme-fixture.spec-support.js';

const stubSuffix = 'Stub';
const { typeScriptWriter, typeScriptNamingService } = createTypescriptModule(
  new ModelNamingService(),
);

/**
 * A model naming service that marks every camelCase name, so a written name shows which language
 * profile cased it.
 */
class StubModelNamingService extends ModelNamingService {
  /**
   * @param name - the name to case.
   * @param casing - the casing model.
   * @returns the camelCase name followed by the stub suffix.
   */
  override toCamelCase(name: string, casing: ICasingModel): string {
    return `${super.toCamelCase(name, casing)}${stubSuffix}`;
  }
}

const hostedStainlessChecker = fileURLToPath(
  new URL('../../../tools/check-no-hosted-stainless.mjs', import.meta.url),
);

describe('createArtefactsModule', () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-artefacts-'));

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  it('no output contains a hosted-Stainless identifier (F34 acceptance 6)', async () => {
    const { model } = await loadAcmeFixture();
    const artefacts = createArtefactsModule(
      typeScriptWriter.languageProfile,
      typeScriptNamingService,
      new SpecPointerService(),
    );
    const outputFiles = [
      artefacts.statsFileService.build(model),
      ...artefacts.typeScriptPackageFilesService.build(model, [
        'src/core/error.ts',
        'src/index.ts',
      ]),
      artefacts.readmeFileService.build(model),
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

  it('writes the README with the language profile it is given', async () => {
    const { model } = await loadAcmeFixture();
    const { readmeFileService } = createArtefactsModule(
      createTypescriptModule(new StubModelNamingService()).typeScriptWriter.languageProfile,
      typeScriptNamingService,
      new SpecPointerService(),
    );

    expect(readmeFileService.build(model).content).toContain(stubSuffix);
  });
});
