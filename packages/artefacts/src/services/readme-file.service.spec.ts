import type { IJsonObject } from '@stainlex/config';
import { SpecPointerService } from '@stainlex/openapi';
import { type ISdkModel, ModelNamingService } from '@stainlex/sdk-model';
import { createTypescriptModule } from '@stainlex/target-typescript';
import { describe, expect, it } from 'vitest';

import { MissingPackageNameException } from '../exceptions/missing-package-name.exception.js';
import { createArtefactsModule } from '../artefacts.module.js';
import { loadAcmeFixture } from './acme-fixture.spec-support.js';

const acmeFixture = await loadAcmeFixture();

describe('ReadmeFileService', () => {
  const { model } = acmeFixture;
  const { typeScriptWriter, typeScriptNamingService } = createTypescriptModule(
    new ModelNamingService(),
  );
  const { readmeFileService } = createArtefactsModule(
    typeScriptWriter.languageProfile,
    typeScriptNamingService,
    new SpecPointerService(),
  );
  const readme = readmeFileService.build(model);

  it('is README.md titled "Acme TypeScript API Library", with the docs link and install command', () => {
    expect(readme.path).toBe('README.md');
    expect(readme.content.startsWith('# Acme TypeScript API Library\n')).toBe(true);
    expect(readme.content).toContain('[https://docs.acme.example](https://docs.acme.example)');
    expect(readme.content).toContain('```sh\nnpm install acme\n```');
  });

  it("README usage block calls client.accounts.create({ name: 'Jane' }) from the model's README example", () => {
    const usage = readme.content.split('## Usage')[1]?.split('## Handling errors')[0] ?? '';

    expect(usage).toContain("import Acme from 'acme';");
    expect(usage).toContain(
      "process.env['ACME_API_KEY'], // This is the default and can be omitted",
    );
    expect(usage).toContain("const response = await client.accounts.create({ name: 'Jane' });");
  });

  it('reuses the example call in the error, retry and timeout sections, and takes defaults from the SDK model', () => {
    expect(readme.content).toContain(
      "const response = await client.accounts.create({ name: 'Jane' }).catch(async (err) => {",
    );
    expect(readme.content).toContain(
      "await client.accounts.create({ name: 'Jane' }, { maxRetries: 5 });",
    );
    expect(readme.content).toContain(
      "await client.accounts.create({ name: 'Jane' }, { timeout: 5 * 1000 });",
    );
    expect(readme.content).toContain('automatically retried 2 times by default');
    expect(readme.content).toContain('Requests time out after 60 seconds by default');
  });

  it('documents only what the SDK has: no streaming, webhooks or pagination for the M0 runtime', () => {
    for (const heading of ['Pagination', 'Streaming', 'Webhooks']) {
      expect(readme.content).not.toContain(heading);
    }
  });

  it('writes the same bytes on every run', () => {
    expect(readmeFileService.build(model)).toEqual(readme);
  });

  it('writes a README with no method call when the SDK model has no README example', () => {
    const content = readmeFileService.build({ ...model, readmeExamples: [] }).content;

    expect(content).not.toContain('client.accounts');
    expect(content).toContain('const client = new Acme({');
  });

  it('writes no docs link when the SDK model has none', () => {
    expect(readmeFileService.build({ ...model, docsUrl: null }).content).not.toContain(
      'documentation can be found',
    );
  });

  /** The fixture's model with one README example calling `accounts.<methodName>`. */
  function withExample(methodName: string, params: IJsonObject): ISdkModel {
    return {
      ...model,
      readmeExamples: [
        {
          name: 'default',
          resourcePath: ['accounts'],
          methodName,
          params,
          responseProperty: null,
          assignTo: null,
          fileParam: null,
          filePath: null,
          exampleProperties: null,
        },
      ],
    };
  }

  it('renders positional arguments before the params object', () => {
    expect(
      readmeFileService.build(withExample('retrieve', { account_id: 'acc_1' })).content,
    ).toContain("const response = await client.accounts.retrieve('acc_1');");
  });

  it('fails as an internal fault when an example misses a positional value the model promised (m1)', () => {
    expect(() => readmeFileService.build(withExample('retrieve', {}))).toThrow(
      'README example default gives no account_id',
    );
  });

  it("escapes quotes and backslashes in an example's string values", () => {
    expect(
      readmeFileService.build(withExample('create', { name: "Jane's \\ name" })).content,
    ).toContain("client.accounts.create({ name: 'Jane\\'s \\\\ name' })");
  });

  it('renders nested object, array and null values in an example as TypeScript literals', () => {
    const nested = withExample('create', {
      name: 'Jane',
      nickname: { 'x-tag': [1, true, null], empty: {} },
    });

    expect(readmeFileService.build(nested).content).toContain(
      "client.accounts.create({ name: 'Jane', nickname: { 'x-tag': [1, true, null], empty: {} } })",
    );
  });

  it('fails clearly when the SDK model names no package for the typescript target', () => {
    expect(() => readmeFileService.build({ ...model, targetPackages: [] })).toThrow(
      MissingPackageNameException,
    );
  });
});
