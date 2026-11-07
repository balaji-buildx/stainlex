import { describe, expect, it } from 'vitest';

import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';

/** A spec with one endpoint: the licence and header settings do not depend on what it has. */
const specYaml = [
  'openapi: 3.0.3',
  'info: { title: Cards, version: 1.0.0 }',
  'paths:',
  '  /health:',
  '    get:',
  "      responses: { '204': { description: ok } }",
  '',
].join('\n');

/**
 * Builds the SDK model of a config with the `settings` lines given.
 *
 * @param settingsLines - the `settings` entries, each indented two spaces; none writes no section.
 * @returns the model and every finding.
 */
function buildWithSettings(settingsLines: readonly string[]): Promise<IInlineBuild> {
  const configYaml = [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    ...(settingsLines.length === 0 ? [] : ['settings:', ...settingsLines]),
    'targets:',
    '  typescript: { package_name: acme }',
    'resources:',
    '  $client:',
    '    methods:',
    '      health: get /health',
    '',
  ].join('\n');
  return buildInlineSdkModel(specYaml, configYaml);
}

describe('settings.license and settings.file_header (F34)', () => {
  it('without settings the licence is Apache-2.0 and there is no file header', async () => {
    const { model } = await buildWithSettings([]);

    expect(model.client.license).toEqual({ name: 'Apache-2.0', contents: null, extension: '' });
    expect(model.client.fileHeader).toBeNull();
  });

  it('the model carries organization.name as written, for the licence holder line', async () => {
    const { model } = await buildWithSettings([]);

    expect(model.organizationName).toBe('acme');
  });

  it('license MIT is the MIT licence, which has no custom contents', async () => {
    const { model, diagnostics } = await buildWithSettings(['  license: MIT']);

    expect(model.client.license).toEqual({ name: 'MIT', contents: null, extension: '' });
    expect(diagnostics.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
  });

  it('a custom licence carries its name, contents and extension as written', async () => {
    const { model, diagnostics } = await buildWithSettings([
      '  license:',
      '    name: BUSL-1.1',
      '    contents: Business Source License text',
      '    extension: .md',
    ]);

    expect(model.client.license).toEqual({
      name: 'BUSL-1.1',
      contents: 'Business Source License text',
      extension: '.md',
    });
    expect(diagnostics.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
  });

  it('file_header is read as written, and honoured without a finding', async () => {
    const { model, diagnostics } = await buildWithSettings([
      '  file_header: |-',
      '    Copyright Acme.',
      '    All rights reserved.',
    ]);

    expect(model.client.fileHeader).toBe('Copyright Acme.\nAll rights reserved.');
    expect(diagnostics.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
  });
});
