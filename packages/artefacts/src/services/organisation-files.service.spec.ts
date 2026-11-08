import type { ICodeflowConfig, IStainlessConfig } from '@stainlex/config';
import { PackageManager, type ISdkModel } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { loadAcmeFixture } from './acme-fixture.spec-support.js';
import { OrganisationFilesService } from './organisation-files.service.js';

const acmeFixture = await loadAcmeFixture();

/**
 * Builds a config that is the fixture's with the given organisation keys and code owners.
 *
 * @param organisation - keys to merge over the fixture's `organization` section.
 * @param codeOwners - the `codeflow.code_owners` map, or `undefined` for no `codeflow` section.
 */
function configWith(
  organisation: Partial<IStainlessConfig['organization']>,
  codeOwners?: ICodeflowConfig['code_owners'],
): IStainlessConfig {
  return {
    ...acmeFixture.config,
    organization: { name: 'acme', ...organisation },
    ...(codeOwners === undefined ? {} : { codeflow: { code_owners: codeOwners } }),
  };
}

/**
 * Builds the organisation files and returns the one at a path.
 *
 * @param model - the SDK model.
 * @param config - the validated config.
 * @param path - the file to find.
 * @returns the file's content, or `undefined` when it was not written.
 */
function contentAt(model: ISdkModel, config: IStainlessConfig, path: string): string | undefined {
  return new OrganisationFilesService().build(model, config).find((file) => file.path === path)
    ?.content;
}

describe('OrganisationFilesService', () => {
  const { model } = acmeFixture;

  it('always writes CONTRIBUTING.md, naming the client, the scripts and src/lib', () => {
    const content = contentAt(
      { ...model, client: { ...model.client, packageManager: PackageManager.pnpm } },
      configWith({}),
      'CONTRIBUTING.md',
    );

    expect(content).toContain('Acme');
    expect(content).toContain('pnpm install');
    for (const script of ['build', 'lint', 'test', 'mock']) {
      expect(content).toContain(`pnpm run ${script}`);
    }
    expect(content).toContain('src/lib');
  });

  it.each([
    [PackageManager.pnpm, 'pnpm install', 'pnpm run build'],
    [PackageManager.yarn, 'yarn install', 'yarn build'],
    [PackageManager.npm, 'npm install', 'npm run build'],
  ])('CONTRIBUTING.md follows the package manager %s', (packageManager, install, build) => {
    const content = contentAt(
      { ...model, client: { ...model.client, packageManager } },
      configWith({}),
      'CONTRIBUTING.md',
    );

    expect(content).toContain(install);
    expect(content).toContain(build);
    for (const other of Object.values(PackageManager).filter((name) => name !== packageManager)) {
      expect(content).not.toMatch(new RegExp(String.raw`\b${other} `));
    }
  });

  it('SECURITY.md reports to organization.security_contact', () => {
    const content = contentAt(
      model,
      configWith({ contact: 'dev@acme.example', security_contact: 'security@acme.example' }),
      'SECURITY.md',
    );

    expect(content).toContain('security@acme.example');
    expect(content).not.toContain('dev@acme.example');
  });

  it('SECURITY.md falls back to organization.contact', () => {
    const content = contentAt(model, configWith({ contact: 'dev@acme.example' }), 'SECURITY.md');

    expect(content).toContain('dev@acme.example');
  });

  it('SECURITY.md links security_policy_url and carries security_policy_terms verbatim', () => {
    const content = contentAt(
      model,
      configWith({
        contact: 'dev@acme.example',
        security_policy_url: 'https://acme.example/security',
        security_policy_terms: 'We acknowledge reports within 3 working days.',
      }),
      'SECURITY.md',
    );

    expect(content).toContain('https://acme.example/security');
    expect(content).toContain('We acknowledge reports within 3 working days.');
  });

  it('SECURITY.md with only a policy URL points to the policy and invents no contact', () => {
    const content = contentAt(
      model,
      configWith({ security_policy_url: 'https://acme.example/security' }),
      'SECURITY.md',
    );

    expect(content).toContain('https://acme.example/security');
    expect(content).not.toContain('mailto:');
  });

  it('no contact, policy URL or terms writes no SECURITY.md', () => {
    expect(contentAt(model, configWith({}), 'SECURITY.md')).toBeUndefined();
  });

  it('CODEOWNERS maps /src/lib to @acme/sdk', () => {
    const content = contentAt(
      model,
      configWith({}, { '/src/lib': ['@acme/sdk'], '*': ['@acme/a', '@acme/b'] }),
      'CODEOWNERS',
    );

    expect(content).toBe('/src/lib @acme/sdk\n* @acme/a @acme/b\n');
  });

  it('no code_owners writes no CODEOWNERS', () => {
    expect(contentAt(model, configWith({}), 'CODEOWNERS')).toBeUndefined();
    expect(contentAt(model, configWith({}, {}), 'CODEOWNERS')).toBeUndefined();
  });
});
