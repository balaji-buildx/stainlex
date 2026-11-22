import { fileURLToPath } from 'node:url';

import { SpecPointerService } from '@stainlex/openapi';
import { type INamingOverrideModel, type ISdkModel, ModelNamingService } from '@stainlex/sdk-model';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  buildFixtureModel,
  createTestPythonModule,
} from '../../../targets/python/src/test-support/readme-pipeline.spec-support.js';
import { createTypeScriptWriter } from '../../../targets/typescript/src/test-support/sdk-pipeline.spec-support.js';
import { createArtefactsModule } from '../artefacts.module.js';
import { loadAcmeFixture } from './acme-fixture.spec-support.js';

const acmeFixture = await loadAcmeFixture();
const clientCoreDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/target-python/client-core/', import.meta.url),
);

/** Gives every declared model a `type_name` override for one target. */
function withTypeName(model: ISdkModel, target: string, name: string): ISdkModel {
  const override: INamingOverrideModel = { target, category: 'type_name', name };
  return {
    ...model,
    models: model.models.map((definition) => ({ ...definition, namingOverrides: [override] })),
  };
}

describe('api.md names a model by its target type_name, as the SDK exports it (479-A)', () => {
  const typeScriptWriter = createTypeScriptWriter(new ModelNamingService());
  const typeScriptApiMd = createArtefactsModule(
    typeScriptWriter.languageProfile,
    new SpecPointerService(),
  ).apiMdFileService;

  it('TypeScript: lists the renamed model, and not the spec name', () => {
    const [account] = acmeFixture.model.models;
    expect(account?.name).toBe('Account');
    const plain = typeScriptApiMd.build(acmeFixture.model).content;
    const renamed = typeScriptApiMd.build(
      withTypeName(acmeFixture.model, 'typescript', 'raw_account'),
    ).content;

    expect(plain).toMatch(/>Account<\/a><\/code>/);
    expect(plain).toMatch(/-> Account<\/code>/);
    expect(renamed).toMatch(/>RawAccount<\/a><\/code>/);
    expect(renamed).toMatch(/-> RawAccount<\/code>/);
    expect(renamed).not.toMatch(/\bAccount\b/);
  });

  it("TypeScript: another target's type_name changes nothing", () => {
    expect(
      typeScriptApiMd.build(withTypeName(acmeFixture.model, 'python', 'raw_account')).content,
    ).toBe(typeScriptApiMd.build(acmeFixture.model).content);
  });

  describe('Python (A api.md:93@40155da lists RawContentBlockStartEvent, the exported name)', () => {
    const { pythonWriter } = createTestPythonModule();
    const { apiMdFileService } = createArtefactsModule(
      pythonWriter.languageProfile,
      new SpecPointerService(),
    );
    let skeleton: ISdkModel;

    beforeAll(async () => {
      skeleton = await buildFixtureModel(clientCoreDirectory, ['python']);
    });

    it('lists the renamed model in the types import, and not the spec name', () => {
      const plain = apiMdFileService.build(skeleton).content;
      const renamed = apiMdFileService.build(withTypeName(skeleton, 'python', 'raw_card')).content;

      expect(plain).toMatch(/import Card\b/);
      expect(renamed).toMatch(/import RawCard\b/);
      expect(renamed).not.toMatch(/\bCard\b/);
      expect(plain).toContain('./src/acme/types/card.py">Card</a>');
      expect(renamed).toContain('./src/acme/types/raw_card.py">RawCard</a>');
      expect(renamed).not.toContain('types/card.py');
    });

    it("changes nothing for another target's type_name", () => {
      expect(apiMdFileService.build(withTypeName(skeleton, 'typescript', 'raw_card')).content).toBe(
        apiMdFileService.build(skeleton).content,
      );
    });
  });
});
