import { describe, expect, it } from 'vitest';

import { InvalidReadmeExampleException } from '../exceptions/invalid-readme-example.exception.js';
import { MissingPackageNameException } from '../exceptions/missing-package-name.exception.js';
import { createArtefactsModule } from '../artefacts.module.js';
import { loadAcmeFixture } from './acme-fixture.spec-support.js';

const acmeFixture = await loadAcmeFixture();

describe('ReadmeFileService', () => {
  const { config, model } = acmeFixture;
  const { readmeFileService } = createArtefactsModule();
  const readme = readmeFileService.build(model, config);

  it('is README.md titled "Acme TypeScript API Library", with the docs link and install command', () => {
    expect(readme.path).toBe('README.md');
    expect(readme.content.startsWith('# Acme TypeScript API Library\n')).toBe(true);
    expect(readme.content).toContain('[https://docs.acme.example](https://docs.acme.example)');
    expect(readme.content).toContain('```sh\nnpm install acme\n```');
  });

  it("README usage block calls client.accounts.create({ name: 'Jane' }) from readme.example_requests.default", () => {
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

  it('documents only what the M0 runtime has', () => {
    for (const heading of ['Pagination', 'Streaming', 'Webhooks', 'Logging', 'raw Response']) {
      expect(readme.content).not.toContain(heading);
    }
  });

  it('writes the same bytes on every run', () => {
    expect(readmeFileService.build(model, config)).toEqual(readme);
  });

  it('writes a README with no method call when the config has no example request', () => {
    const withoutExample = { ...config, readme: undefined };
    const content = readmeFileService.build(model, withoutExample).content;

    expect(content).not.toContain('client.accounts');
    expect(content).toContain('const client = new Acme({');
  });

  it('renders positional arguments before the params object', () => {
    const retrieval = {
      ...config,
      readme: {
        example_requests: {
          default: {
            type: 'request' as const,
            endpoint: 'get /accounts/{account_id}',
            params: { account_id: 'acc_1' },
          },
        },
      },
    };

    expect(readmeFileService.build(model, retrieval).content).toContain(
      "const response = await client.accounts.retrieve('acc_1');",
    );
  });

  it('refuses an example whose endpoint is not a configured method', () => {
    const unknownEndpoint = {
      ...config,
      readme: { example_requests: { default: { endpoint: 'delete /accounts' } } },
    };

    expect(() => readmeFileService.build(model, unknownEndpoint)).toThrow(
      InvalidReadmeExampleException,
    );
  });

  it('refuses an example whose method is excluded from typescript, which the SDK does not write', () => {
    const excludedCreate = {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.map((method) =>
          method.name === 'create' ? { ...method, excludedTargets: ['typescript'] } : method,
        ),
      })),
    };

    expect(() => readmeFileService.build(excludedCreate, config)).toThrow(
      InvalidReadmeExampleException,
    );
  });

  it('calls the method an alias points to, not the alias, when both are bound to the endpoint', () => {
    const withAlias = {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.flatMap((method) =>
          method.name === 'create'
            ? [{ ...method, name: 'make', aliasOf: 'create' }, method]
            : [method],
        ),
      })),
    };

    expect(readmeFileService.build(withAlias, config).content).toContain(
      "client.accounts.create({ name: 'Jane' })",
    );
  });

  it('refuses an example with a parameter the method does not take, or without a required one', () => {
    const request = (params: Record<string, string>): typeof config => ({
      ...config,
      readme: { example_requests: { default: { endpoint: 'post /accounts', params } } },
    });

    expect(() => readmeFileService.build(model, request({ name: 'Jane', age: '3' }))).toThrow(
      'age is not a parameter of create',
    );
    expect(() => readmeFileService.build(model, request({ nickname: 'J' }))).toThrow(
      'name required by create but not given',
    );
  });

  it("escapes quotes and backslashes in an example's string values", () => {
    const quoted = {
      ...config,
      readme: {
        example_requests: {
          default: { endpoint: 'post /accounts', params: { name: "Jane's \\ name" } },
        },
      },
    };

    expect(readmeFileService.build(model, quoted).content).toContain(
      "client.accounts.create({ name: 'Jane\\'s \\\\ name' })",
    );
  });

  it('renders nested object, array and null values in an example as TypeScript literals', () => {
    const nested = {
      ...config,
      readme: {
        example_requests: {
          default: {
            endpoint: 'post /accounts',
            params: { name: 'Jane', nickname: { 'x-tag': [1, true, null], empty: {} } },
          },
        },
      },
    };

    expect(readmeFileService.build(model, nested).content).toContain(
      "client.accounts.create({ name: 'Jane', nickname: { 'x-tag': [1, true, null], empty: {} } })",
    );
  });

  it('fails clearly when the config names no package for the typescript target', () => {
    const nameless = { ...config, targets: { typescript: { skip: true } } };

    expect(() => readmeFileService.build(model, nameless)).toThrow(MissingPackageNameException);
  });
});
